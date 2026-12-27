"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCalls } from "@/lib/api";
import type { BreakoutCall, CalibrationBin, CallsResponse, StarCheck } from "@/lib/types";
import { formatStat, formatDelta } from "@/lib/utils";
import { shortDate } from "@/components/shared/Charts";
import { WatchButton } from "@/components/shared/WatchButton";
import { OddsChip, StarFlag, useStarChecks } from "@/components/shared/Signals";
import { Sparkline } from "@/components/shared/Sparkline";
import { useSparklines } from "@/hooks/useSparklines";
import { useSky } from "@/hooks/useSky";
import { toSkyCalls, type SkyData } from "@/lib/sky";
import { StarSky } from "@/components/shared/StarSky";
import { firstResultBy } from "@/components/dashboard/Opening";

type Filter = "all" | "open" | "hit" | "miss";

const STATUS_LABEL: Record<BreakoutCall["status"], string> = {
  open: "open",
  hit: "came true",
  miss: "missed",
};

export function BreakoutsClient({
  initialCalls,
  initialSky,
}: {
  initialCalls: CallsResponse | null;
  initialSky: SkyData | null;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const { data, isLoading } = useQuery({
    queryKey: ["calls"],
    queryFn: getCalls,
    initialData: initialCalls ?? undefined,
    staleTime: 5 * 60_000,
  });
  const rec = data?.record;
  const calls = (data?.calls ?? []).filter((c) => filter === "all" || c.status === filter);
  const resolved = rec ? rec.hits + rec.misses : 0;
  const { data: sky } = useSky(initialSky);
  const skyCalls = useMemo(() => toSkyCalls(data?.calls ?? []), [data]);
  const due = firstResultBy(data);
  const sparks = useSparklines(calls.map((c) => c.id));
  const checks = useStarChecks(calls.map((c) => c.id));

  return (
    <div className="fade-up">
      <div className="kicker">Breakout calls · predictions with a public track record</div>
      <h1 className="big">
        Called <span className="ember">before the crowd.</span>
      </h1>
      <p className="standfirst">
        Every refresh looks for small repositories (under 5k stars, under a year old) whose stars
        this week are at least 2.5× their own weekly average. Each one becomes a dated call. A call
        comes true if the repo reaches the weekly top {rec?.hit_rank ?? 100} within{" "}
        {rec?.window_days ?? 30} days.{" "}
        {data && !data.model
          ? "Calls will also get odds once enough past breakouts have played out to train a model on."
          : "Each call also gets odds from a model trained on every past breakout we tracked, and the odds are scored too."}
      </p>

      <div className="skypanel">
        <StarSky points={sky?.points ?? []} calls={skyCalls} panorama />
      </div>

      {data && !resolved ? (
        <p className="pending">
          <b>{data.record.open} calls open, none settled yet.</b>{" "}
          {due &&
            `The first ones run out of time on ${due}, and the hit rate starts counting as they settle.`}
        </p>
      ) : (
        <div className="strip">
          <div className="cell">
            <div className="cv e">{rec?.hit_rate != null ? `${rec.hit_rate}%` : "—"}</div>
            <div className="cl">Hit rate{resolved ? ` · ${resolved} resolved` : ""}</div>
          </div>
          <div className="cell">
            <div className="cv g">{rec ? rec.hits : "—"}</div>
            <div className="cl">Came true</div>
          </div>
          <div className="cell">
            <div className="cv">{rec ? rec.open : "—"}</div>
            <div className="cl">Still open</div>
          </div>
          <div className="cell">
            <div className="cv">{rec?.avg_lead_days != null ? `${rec.avg_lead_days}d` : "—"}</div>
            <div className="cl">Avg. days early</div>
          </div>
        </div>
      )}

      <div className="filters" role="group" aria-label="Filter calls">
        {(["all", "open", "hit", "miss"] as Filter[]).map((f) => (
          <button
            key={f}
            className={`chip ${filter === f ? "on" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f === "all" ? "All" : STATUS_LABEL[f]}
          </button>
        ))}
      </div>

      <div className="rulehead">
        Calls <span className="meta">newest first</span>
      </div>
      {isLoading ? (
        Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="skel" style={{ height: 58, marginBottom: 10 }} />
        ))
      ) : calls.length ? (
        calls.map((c) => (
          <CallRow key={c.id} c={c} spark={sparks[String(c.id)]} check={checks[String(c.id)]} />
        ))
      ) : (
        <div className="note">
          {data?.calls.length
            ? "No calls match this filter."
            : "No calls yet. The first ones appear after a few days of history, once a repo's weekly pace can be compared with its own baseline."}
        </div>
      )}

      {data && <OddsReport data={data} />}

      <div className="foot">
        <div className="fb">Breakout calls</div>
        <div className="fm">At most 10 new calls a week · checked every 6h</div>
      </div>
    </div>
  );
}

function CallRow({ c, spark, check }: { c: BreakoutCall; spark?: number[]; check?: StarCheck }) {
  return (
    <Link className="lentry callrow" href={`/repos/${c.id}`}>
      <div className="rk">
        <span className={`callstat ${c.status}`}>{STATUS_LABEL[c.status]}</span>
        <OddsChip prob={c.prob} />
      </div>
      <div>
        <div className="nm">
          {c.full_name}
          {c.language && <span className="lang">{c.language}</span>}
          <StarFlag check={check} />
        </div>
        <div className="ds">
          Called {shortDate(c.called_on)} at {formatStat(c.stars_at_call)} stars, gaining{" "}
          {formatStat(c.gain7_at_call)} a week ({c.accel.toFixed(1)}× its usual pace)
          {c.status === "hit" && c.best_rank != null && (
            <>
              {" "}
              · reached #{c.best_rank}
              {c.lead_days != null ? ` ${c.lead_days} days later` : ""}
            </>
          )}
        </div>
      </div>
      <div className="rt rtwatch">
        <span className="lspark">
          <Sparkline values={spark ?? []} width={56} height={20} color="var(--gain)" />
        </span>
        <div>
          <div className="gv">{formatStat(c.latest_stars)}</div>
          <div className="gl">now · {formatDelta(c.stars_gained_week)}/wk</div>
        </div>
        <WatchButton
          variant="icon"
          repo={{
            id: c.id,
            full_name: c.full_name,
            name: c.full_name.split("/").pop() ?? c.full_name,
            language: c.language,
            momentum_score: c.momentum_score,
            stars_gained_week: c.stars_gained_week,
          }}
        />
      </div>
    </Link>
  );
}

/** Predicted vs. actual hit rate per odds band, as paired bars. */
function CalibrationChart({ bins }: { bins: CalibrationBin[] }) {
  return (
    <div className="calib" role="table" aria-label="Predicted against actual hit rate">
      {bins.map((b) => (
        <div key={b.lo} className="calrow" role="row">
          <span className="calband" role="cell">
            {Math.round(b.lo * 100)}–{Math.round(b.hi * 100)}%
          </span>
          <span className="calbars" role="cell">
            <span
              className="calbar pred"
              style={{ width: `${b.predicted}%` }}
              title={`Predicted ${b.predicted}%`}
            />
            <span
              className="calbar act"
              style={{ width: `${b.actual}%` }}
              title={`Came true ${b.actual}%`}
            />
          </span>
          <span className="calnums" role="cell">
            {b.predicted}% → <b>{b.actual}%</b> <em>({b.n})</em>
          </span>
        </div>
      ))}
    </div>
  );
}

/** How trustworthy the odds are: a backtest on history, then the live record as calls resolve. */
function OddsReport({ data }: { data: CallsResponse }) {
  const m = data.model;
  const bt = m?.backtest;
  const live = data.live_calibration;
  const firstOpen = data.calls
    .filter((c) => c.status === "open" && c.prob != null)
    .map((c) => c.called_on)
    .sort()[0];
  const settles = firstOpen
    ? shortDate(
        new Date(
          new Date(firstOpen).getTime() + (data.record.window_days + 1) * 86_400_000,
        ).toISOString(),
      )
    : null;
  return (
    <>
      <div className="rulehead">
        How good are the odds? <span className="meta">scored like a weather forecast</span>
      </div>
      {!m ? (
        <div className="note">
          The odds model needs at least 40 past breakouts with known outcomes. It trains itself once
          the history is there.
        </div>
      ) : (
        <div className="oddsreport">
          <p className="oddslead">
            Trained on {formatStat(m.samples)} past breakouts, {m.base_rate}% of which reached the
            top list.
            {bt && (
              <>
                {" "}
                On the most recent {bt.test_n} (held back from training), the model&apos;s top third
                came true <b>{bt.top_third_rate}%</b> of the time, against {bt.base_rate}% for all
                of them.
                {bt.skill != null && (
                  <>
                    {" "}
                    Its accuracy score is{" "}
                    <b>
                      {bt.skill > 0
                        ? `${Math.round(bt.skill * 100)}% better`
                        : `${Math.round(-bt.skill * 100)}% worse`}
                    </b>{" "}
                    than always guessing the average.
                  </>
                )}
              </>
            )}
          </p>
          {m.usable === false && (
            <p className="oddsnote">
              That isn&apos;t good enough to trust yet, so the model sits out: every call shows the
              average odds ({m.base_rate}%) and calls go to the sharpest acceleration, as before. It
              retrains daily on the newest history and takes over once it beats the average by at
              least 5% on a held-out set with at least 8 breakouts that came true, so a lucky streak
              can&apos;t switch it on.
            </p>
          )}
          {bt && bt.bins.length > 0 && (
            <>
              <div className="calhead">
                Backtest · {shortDate(bt.test_from)} to {shortDate(bt.test_to)}
                <span className="legend">
                  <i className="pred" /> predicted <i className="act" /> came true
                </span>
              </div>
              <CalibrationChart bins={bt.bins} />
            </>
          )}
          <div className="calhead">Live calls</div>
          {live && live.n > 0 ? (
            <CalibrationChart bins={live.bins} />
          ) : (
            <p className="emptyline">
              Live calls are scored here as they resolve
              {settles ? `; the first ones with odds settle around ${settles}` : ""}. When the bars
              match, the odds mean what they say.
            </p>
          )}
        </div>
      )}
    </>
  );
}
