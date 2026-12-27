"use client";

/** How the score is made up, and the model's call. */
import Link from "next/link";
import type { MomentumBreakdown, RepoDetail } from "@/lib/types";
import { formatStat } from "@/lib/utils";
import { shortDate } from "@/components/shared/Charts";
import { OddsChip } from "@/components/shared/Signals";

const PART_LABELS: Record<keyof MomentumBreakdown["parts"], string> = {
  stars: "Star velocity",
  forks: "Fork velocity",
  contributors: "New contributors",
  commits: "Commit activity",
  issues: "Issues opened",
};
const PART_MAX: Record<keyof MomentumBreakdown["parts"], number> = {
  stars: 45,
  forks: 20,
  contributors: 20,
  commits: 10,
  issues: 5,
};

export function ScoreBreakdown({ b, score }: { b: MomentumBreakdown; score: number }) {
  const keys = Object.keys(PART_LABELS) as (keyof MomentumBreakdown["parts"])[];
  return (
    <div className="chartcard" style={{ marginTop: 22 }}>
      <h4>
        How the score is built <span>week of {shortDate(b.week_start)}</span>
      </h4>
      {keys.map((k) => (
        <div key={k} className="bdrow">
          <span className="bdl">{PART_LABELS[k]}</span>
          <span className="bdbar">
            <i style={{ width: `${(b.parts[k] / PART_MAX[k]) * 100}%` }} />
          </span>
          <span className="bdv">
            {b.parts[k].toFixed(1)} <em>/ {PART_MAX[k]}</em>
          </span>
        </div>
      ))}
      <div className="bdfoot">
        {b.recency_multiplier > 1
          ? `× ${b.recency_multiplier} new-project bonus = ${Math.round(score)}`
          : `= ${Math.round(score)} momentum`}
      </div>
    </div>
  );
}

/** "We called this" line for repos that were flagged as breakout calls. */
export function CallNote({ call }: { call: NonNullable<RepoDetail["breakout_call"]> }) {
  const on = shortDate(call.called_on);
  const text =
    call.status === "hit"
      ? `Called as a breakout on ${on} at ${formatStat(call.stars_at_call)} stars. It reached #${call.best_rank} on the weekly list${
          call.hit_on ? ` on ${shortDate(call.hit_on)}` : ""
        }.`
      : call.status === "open"
        ? `Called as a breakout on ${on} at ${formatStat(call.stars_at_call)} stars. Still open.`
        : `Called as a breakout on ${on}, but it did not reach the weekly top list in time.`;
  return (
    <Link className={`callnote ${call.status}`} href="/breakouts">
      ◎ {text} {call.status === "open" && <OddsChip prob={call.prob} />}
    </Link>
  );
}
