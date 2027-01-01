"""
The SQL the unit tests can't reach, run on a real, empty Postgres. CI provides
one; locally, set TEST_DATABASE_URL to a throwaway database or these skip.
"""

import asyncio
import os
from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.api.v1.repositories import list_repositories
from app.core.schema_upgrade import ensure_schema
from app.services.digest_service import call_record, daily_stars
from app.workers.enrichment import _growth_rows
from app.workers.explainers import BACKTEST_SQL

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL not set")

START = date(2026, 11, 23)  # first stored day: its gain is a placeholder 0


def run(check):
    async def go():
        engine = create_async_engine(URL, poolclass=NullPool)
        try:
            async with AsyncSession(engine) as s:
                assert await ensure_schema(s) == 0  # bootstraps if empty, RLS on everywhere
                await s.execute(text("TRUNCATE repositories CASCADE"))
                await check(s)
        finally:
            await engine.dispose()

    asyncio.run(go())


async def add_repo(s, rid: int, gains: list[int]):
    await s.execute(
        text(
            "INSERT INTO repositories (id, github_id, owner, name, full_name, latest_stars, github_created_at) "
            "VALUES (:i, :i, 'o', :n, :f, 1000, '2026-09-01')"
        ),
        {"i": rid, "n": f"r{rid}", "f": f"o/r{rid}"},
    )
    total = 1000
    for i, gain in enumerate(gains):
        total += gain
        await s.execute(
            text("INSERT INTO daily_metrics (repository_id, date, stars_total, stars_gained) VALUES (:r, :d, :t, :g)"),
            {"r": rid, "d": START + timedelta(days=i), "t": total, "g": gain},
        )


def test_steady_repo_is_not_accelerating_on_short_history():
    async def check(s):
        # 30 stars every day, 15 days stored: 7 measured days before this week.
        await add_repo(s, 1, [0] + [30] * 14)
        row = (await _growth_rows(s, START + timedelta(days=14)))[0]
        assert row["gain7"] == 210
        assert row["prior_avg"] == 210

        # One day earlier there are only 6 measured days: too few to judge.
        await s.execute(text("DELETE FROM daily_metrics WHERE date = :d"), {"d": START + timedelta(days=14)})
        assert (await _growth_rows(s, START + timedelta(days=13)))[0]["prior_avg"] is None

    run(check)


def test_backtest_uses_the_same_baseline():
    async def check(s):
        await add_repo(s, 1, [0] + [30] * 49)  # steady: never a breakout
        await add_repo(s, 2, [0] + [10] * 13 + [50] * 36)  # really speeds up fivefold
        rows = (
            await s.execute(
                text(BACKTEST_SQL),
                {
                    "hit_rank": 0,
                    "max_stars": 5000,
                    "min_gain": 150,
                    "min_accel": 2.5,
                    "max_age": 365,
                    "window": 30,
                },
            )
        ).fetchall()
        assert [r.rid for r in rows] == [2]
        assert float(rows[0].accel) >= 2.5

    run(check)


def test_daily_stars_are_grouped_by_repo_from_the_given_day():
    async def check(s):
        await add_repo(s, 1, [0, 5, 7])
        await add_repo(s, 2, [0, 9])
        await add_repo(s, 3, [0, 4, 4])
        second = START + timedelta(days=1)
        assert await daily_stars(s, [1, 2], second) == {
            1: [[second, 5], [second + timedelta(days=1), 7]],
            2: [[second, 9]],
        }
        assert await daily_stars(s, [], second) == {}

    run(check)


def test_each_call_carries_its_recent_daily_stars():
    async def check(s):
        today = datetime.now(UTC).date()
        await add_repo(s, 1, [])
        await add_repo(s, 2, [])
        for day, gained in [(today - timedelta(days=40), 3), (today - timedelta(days=1), 12)]:
            await s.execute(
                text(
                    "INSERT INTO daily_metrics (repository_id, date, stars_total, stars_gained) VALUES (1, :d, 1, :g)"
                ),
                {"d": day, "g": gained},
            )
        for rid in (1, 2):
            await s.execute(
                text(
                    "INSERT INTO breakout_calls (repository_id, called_on, stars_at_call, gain7_at_call, accel) "
                    "VALUES (:r, :d, 1000, 200, 4)"
                ),
                {"r": rid, "d": today - timedelta(days=2)},
            )
        days = {c["id"]: c["days"] for c in (await call_record(s))["calls"]}
        # The 40-day-old count is outside the window, and a repo with no counts gets an empty list.
        assert days == {1: [[today - timedelta(days=1), 12]], 2: []}

    run(check)


def test_cleanup_removes_only_the_listed_calls():
    async def check(s):
        for rid, day, accel in [
            (461, date(2026, 12, 7), 6.9),  # listed: removed
            (1170, date(2026, 12, 8), 10.71),  # qualified: kept, corrected
            (334, date(2026, 12, 20), 3.0),  # listed repo called again later: untouched
            (9999, date(2026, 12, 7), 3.0),  # never listed: untouched
        ]:
            await add_repo(s, rid, [])
            await s.execute(
                text(
                    "INSERT INTO breakout_calls (repository_id, called_on, stars_at_call, gain7_at_call, accel) "
                    "VALUES (:r, :d, 1000, 200, :a)"
                ),
                {"r": rid, "d": day, "a": accel},
            )
        await s.commit()
        for _ in range(2):  # safe to repeat: it runs before every refresh
            await ensure_schema(s)
            rows = (await s.execute(text("SELECT repository_id, accel FROM breakout_calls"))).fetchall()
            assert {r[0]: float(r[1]) for r in rows} == {1170: 4.08, 334: 3.0, 9999: 3.0}

    run(check)


@pytest.mark.parametrize("sort", ["stars_gained_today", "stars_gained_week", "momentum_score", "latest_stars"])
def test_pages_show_every_tied_repo_exactly_once(monkeypatch, sort):
    async def no_cache(*_args, **_kwargs):
        return None

    monkeypatch.setattr("app.api.v1.repositories.cache_get", no_cache)
    monkeypatch.setattr("app.api.v1.repositories.cache_set", no_cache)

    async def check(s):
        # Inserted out of id order, all tied except one.
        for rid in [*range(2, 301, 2), *range(1, 301, 2)]:
            await add_repo(s, rid, [])
        await s.execute(text(f"UPDATE repositories SET {sort} = 50 WHERE id <> 77"))
        await s.execute(text(f"UPDATE repositories SET {sort} = 90 WHERE id = 77"))

        seen = []
        for page in range(1, 16):
            result = await list_repositories(sort=sort, language=None, category=None, page=page, limit=20, db=s)
            seen += [item["id"] for item in result["items"]]
        assert seen == [77, *(i for i in range(1, 301) if i != 77)]

    run(check)
