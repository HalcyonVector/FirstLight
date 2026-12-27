"""
Idempotent schema additions on top of base_schema.sql.

The refresh pipeline applies these before every run (and the API tries once at
startup), so new tables appear on the hosted database without a manual
migration step. Every statement is safe to run repeatedly. On an empty
database the base schema is applied first, so a new project needs no SQL
pasted by hand.
"""

import logging
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)

DDL = [
    # Growth-curve stage, recomputed every scoring run.
    "ALTER TABLE repositories ADD COLUMN IF NOT EXISTS lifecycle VARCHAR(20)",
    # Weekly breakout predictions and whether they came true.
    """
    CREATE TABLE IF NOT EXISTS breakout_calls (
        id               BIGSERIAL PRIMARY KEY,
        repository_id    BIGINT NOT NULL UNIQUE REFERENCES repositories(id) ON DELETE CASCADE,
        called_on        DATE NOT NULL,
        stars_at_call    INT NOT NULL,
        gain7_at_call    INT NOT NULL,
        accel            NUMERIC(6,2) NOT NULL,
        hit_on           DATE,
        best_rank        INT
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_calls_called_on ON breakout_calls(called_on DESC)",
    # Recent GitHub releases for top and watched repos.
    """
    CREATE TABLE IF NOT EXISTS repo_releases (
        id               BIGSERIAL PRIMARY KEY,
        repository_id    BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
        tag              VARCHAR(200) NOT NULL,
        name             VARCHAR(300),
        published_at     TIMESTAMPTZ NOT NULL,
        url              TEXT,
        prerelease       BOOLEAN NOT NULL DEFAULT FALSE,
        snippet          VARCHAR(300),
        UNIQUE (repository_id, tag)
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_releases_published ON repo_releases(published_at DESC)",
    # Stargazer samples stopped working when GitHub hid stargazer lists (June 2026);
    # the table never held rows in production.
    "DROP TABLE IF EXISTS star_quality",
    # This week's stars vs. forks for fast growers, rebuilt every run.
    """
    CREATE TABLE IF NOT EXISTS star_activity (
        repository_id    BIGINT PRIMARY KEY REFERENCES repositories(id) ON DELETE CASCADE,
        checked_on       DATE NOT NULL,
        stars_week       INT NOT NULL,
        forks_week       INT NOT NULL,
        typical_ratio    NUMERIC(6,4) NOT NULL,
        verdict          VARCHAR(20) NOT NULL
    )
    """,
    # Odds a call comes true, from the model in call_model at the time of the call.
    "ALTER TABLE breakout_calls ADD COLUMN IF NOT EXISTS prob NUMERIC(4,3)",
    # Days a repo's stars jumped, and what we found behind each jump.
    """
    CREATE TABLE IF NOT EXISTS star_spikes (
        id               BIGSERIAL PRIMARY KEY,
        repository_id    BIGINT NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
        spike_date       DATE NOT NULL,
        gain             INT NOT NULL,
        baseline         INT NOT NULL,
        causes           JSONB NOT NULL DEFAULT '[]'::jsonb,
        checked_at       TIMESTAMPTZ,
        UNIQUE (repository_id, spike_date)
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_spikes_date ON star_spikes(spike_date DESC)",
    # Which version of the cause-matching rules a spike was explained with.
    "ALTER TABLE star_spikes ADD COLUMN IF NOT EXISTS rule SMALLINT NOT NULL DEFAULT 1",
    # The fitted odds model and its backtest (one row, replaced daily).
    """
    CREATE TABLE IF NOT EXISTS call_model (
        id               SMALLINT PRIMARY KEY DEFAULT 1,
        trained_on       DATE NOT NULL,
        samples          INT NOT NULL,
        positives        INT NOT NULL,
        base_rate        INT NOT NULL,
        model            JSONB NOT NULL,
        backtest         JSONB
    )
    """,
    # Every breakout the backtest has seen, kept after daily_metrics is pruned
    # (90 days) so the odds model's training set keeps growing. ~1 row a day.
    """
    CREATE TABLE IF NOT EXISTS call_samples (
        repository_id    BIGINT PRIMARY KEY REFERENCES repositories(id) ON DELETE CASCADE,
        sample_date      DATE NOT NULL,
        accel            NUMERIC(10,2) NOT NULL,
        gain7            INT NOT NULL,
        stars            INT NOT NULL,
        age              INT NOT NULL,
        best_rank        INT
    )
    """,
    # Per repo: its biggest week, where it is now, and when it fell to half.
    """
    CREATE TABLE IF NOT EXISTS hype_curves (
        repository_id    BIGINT PRIMARY KEY REFERENCES repositories(id) ON DELETE CASCADE,
        peak_on          DATE NOT NULL,
        peak_gain7       INT NOT NULL,
        now_gain7        INT NOT NULL,
        half_on          DATE,
        commits_peak     INT NOT NULL DEFAULT 0,
        commits_now      INT NOT NULL DEFAULT 0,
        as_of            DATE NOT NULL
    )
    """,
    # Same columns as the UNIQUE (repository_id, date) index, which Postgres
    # can already scan in either direction. Dropping it frees ~15-20 MB.
    "DROP INDEX IF EXISTS idx_daily_repo_date",
    # The first 20 calls after the November 2026 database reset divided about one
    # week of history by three, overstating acceleration roughly 3x. Recomputed
    # from daily_metrics, these 15 never met the 2.5x bar. They go whether or not
    # they later came true: keeping only the lucky ones would flatter the record.
    """
    DELETE FROM breakout_calls c
    USING (VALUES
        (461, DATE '2026-12-07'), (1526, DATE '2026-12-07'), (4132, DATE '2026-12-07'),
        (334, DATE '2026-12-07'), (3057, DATE '2026-12-07'), (1387, DATE '2026-12-07'),
        (3136, DATE '2026-12-07'), (1522, DATE '2026-12-07'), (1874, DATE '2026-12-07'),
        (302, DATE '2026-12-06'), (2678, DATE '2026-12-06'), (700, DATE '2026-12-06'),
        (869, DATE '2026-12-06'), (1405, DATE '2026-12-06'), (3140, DATE '2026-12-06')
    ) AS bad(id, called_on)
    WHERE c.repository_id = bad.id AND c.called_on = bad.called_on
    """,
    # The other 5 did qualify; store their corrected acceleration.
    """
    UPDATE breakout_calls c SET accel = fixed.accel
    FROM (VALUES
        (1170, DATE '2026-12-08', 4.08), (2007, DATE '2026-12-06', 9.72),
        (903, DATE '2026-12-06', 5.14), (2724, DATE '2026-12-06', 4.58),
        (1731, DATE '2026-12-06', 4.55)
    ) AS fixed(id, called_on, accel)
    WHERE c.repository_id = fixed.id AND c.called_on = fixed.called_on
      AND c.accel <> fixed.accel
    """,
]

# Supabase serves every public table over its REST API to anyone holding the
# project's anon key, which ships in the dashboard and is not a secret. Turning
# on row-level security with no policies shuts that door. The backend is
# unaffected: it connects as the tables' owner, and owners bypass RLS. Only
# tables this role owns are touched. Runs after DDL so new tables are covered.
LOCK_DOWN = """
    DO $$
    DECLARE t record;
    BEGIN
        FOR t IN
            SELECT c.relname FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind = 'r'
              AND NOT c.relrowsecurity
              AND pg_get_userbyid(c.relowner) = current_user
        LOOP
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
        END LOOP;
    END $$
"""

OPEN_TABLES = """
    SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
"""


BASE_SCHEMA = Path(__file__).with_name("base_schema.sql")


async def bootstrap_if_empty(session: AsyncSession) -> bool:
    """Create the base tables and seed categories on a database that has none. True if it did."""
    # The API's startup and a refresh can both arrive at an empty database;
    # the lock makes the second wait, then find the tables already there.
    await session.execute(text("SELECT pg_advisory_xact_lock(727001)"))
    exists = (await session.execute(text("SELECT to_regclass('public.repositories')"))).scalar()
    if exists is not None:
        return False
    logger.warning("Empty database: applying %s", BASE_SCHEMA.name)
    # A multi-statement script (with $$ function bodies) needs the driver's
    # simple-query path; SQLAlchemy's text() runs one prepared statement.
    conn = await session.connection()
    raw = await conn.get_raw_connection()
    await raw.driver_connection.execute(BASE_SCHEMA.read_text(encoding="utf-8"))
    await session.commit()
    return True


async def ensure_schema(session: AsyncSession) -> int:
    """Apply DDL, then lock down public tables. Returns tables still without RLS (-1 if unknown)."""
    await bootstrap_if_empty(session)
    # Give up quickly rather than queue behind a long pipeline transaction.
    await session.execute(text("SET LOCAL lock_timeout = '5s'"))
    for stmt in DDL:
        await session.execute(text(stmt))
    await session.commit()
    return await lock_down_public_tables(session)


async def lock_down_public_tables(session: AsyncSession) -> int:
    """Enable RLS on public tables; returns how many are still open. Never raises."""
    try:
        await session.execute(text("SET LOCAL lock_timeout = '5s'"))
        await session.execute(text(LOCK_DOWN))
        await session.commit()
        still_open = int((await session.execute(text(OPEN_TABLES))).scalar() or 0)
    except Exception as exc:  # noqa: BLE001 -- must not stop the pipeline
        await session.rollback()
        logger.warning("Could not enable row-level security: %s", exc)
        return -1
    if still_open:
        logger.warning("%d public table(s) still have row-level security off", still_open)
    else:
        logger.info("Row-level security is on for every public table")
    return still_open


async def storage_report(session: AsyncSession) -> tuple[int, list[tuple[str, int]]]:
    """Total database size and the largest tables (bytes, including indexes)."""
    total = (await session.execute(text("SELECT pg_database_size(current_database())"))).scalar()
    rows = (
        await session.execute(
            text(
                """
                SELECT relname, pg_total_relation_size(relid) AS bytes
                FROM pg_catalog.pg_statio_user_tables
                ORDER BY bytes DESC
                LIMIT 8
                """
            )
        )
    ).fetchall()
    return int(total or 0), [(r[0], int(r[1])) for r in rows]
