"use client";

/** Why the repo jumped, what happened after, and whether its stars look real. */
import type { StarSpike, HypeCurve, RepoStarCheck } from "@/lib/types";
import { formatStat, formatDelta } from "@/lib/utils";
import { shortDate } from "@/components/shared/Charts";
import { CAUSE_LABEL, causeStats } from "@/lib/markers";

/** Each recent star spike with what we found behind it. */
export function WhyItJumped({ spikes }: { spikes: StarSpike[] }) {
  return (
    <div className="chartcard whyjump">
      <h4>
        Why it jumped <span>Hacker News, Lobsters, Bluesky and releases, checked each refresh</span>
      </h4>
      {spikes.map((s) => (
        <div key={s.date} className="spikerow">
          <div className="spikeday">
            <b>+{formatStat(s.gain)}</b>
            <span>
              {shortDate(s.date)} · usually {formatStat(s.baseline)}/day
            </span>
          </div>
          <div className="spikecauses">
            {s.causes.length ? (
              s.causes.map((c, i) => (
                <a
                  key={i}
                  href={c.url ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`cause ${c.kind}`}
                >
                  <span className="ck">{CAUSE_LABEL[c.kind]}</span>
                  <span className="ct">{c.title}</span>
                  {c.kind !== "release" && <span className="cm">{causeStats(c)}</span>}
                </a>
              ))
            ) : (
              <span className="nocause">
                No public trigger found on Hacker News, Lobsters, Bluesky or in releases. It may
                have come from X, YouTube or a newsletter, which can&apos;t be searched for free.
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Where the repo is relative to its biggest week. */
export function AfterTheHype({ h }: { h: HypeCurve }) {
  const pct = h.peak_gain7 ? Math.round((100 * h.now_gain7) / h.peak_gain7) : 0;
  const halfDays = h.half_on
    ? Math.round((new Date(h.half_on).getTime() - new Date(h.peak_on).getTime()) / 86_400_000)
    : null;
  const commitsHeld = h.commits_peak > 0 ? h.commits_now >= Math.max(1, h.commits_peak / 2) : null;
  return (
    <div className="chartcard" style={{ marginTop: 22 }}>
      <h4>
        After the hype <span>peak week ended {shortDate(h.peak_on)}</span>
      </h4>
      <div className="bdrow">
        <span className="bdl">Now vs peak</span>
        <span className="bdbar">
          <i style={{ width: `${Math.min(100, pct)}%` }} />
        </span>
        <span className="bdv">{pct}%</span>
      </div>
      <p className="sigwhy">
        Best week: {formatDelta(h.peak_gain7)} stars. This week: {formatDelta(h.now_gain7)}.{" "}
        {halfDays != null
          ? `Weekly stars fell to half the peak ${halfDays} day${halfDays === 1 ? "" : "s"} later.`
          : "Weekly stars have not fallen to half the peak."}{" "}
        {commitsHeld === true && "Commit activity has held up."}
        {commitsHeld === false && "Commit activity has dropped off since."}
      </p>
    </div>
  );
}

const STAR_VERDICT: Record<RepoStarCheck["verdict"], string> = {
  organic: "Forks keep pace",
  mixed: "Few forks for its stars",
  suspicious: "Stars without forks",
};

/** This week's forks per star, against the typical fast-growing repo's. */
export function StarCheck({ q }: { q: RepoStarCheck }) {
  const ratio = q.stars_week > 0 ? q.forks_week / q.stars_week : 0;
  const rel = q.typical_ratio > 0 ? Math.round((100 * ratio) / q.typical_ratio) : 0;
  const per = (r: number) => (r > 0 ? `1 fork per ${Math.round(1 / r)} stars` : "no forks");
  return (
    <div className="chartcard" style={{ marginTop: 22 }}>
      <h4>
        Star check <span>this week</span>
      </h4>
      <div className={`starverdict ${q.verdict}`}>{STAR_VERDICT[q.verdict]}</div>
      <div className="bdrow">
        <span className="bdl">Forks vs typical</span>
        <span className="bdbar">
          <i style={{ width: `${Math.min(100, rel)}%` }} />
        </span>
        <span className="bdv">{rel}%</span>
      </div>
      <p className="sigwhy">
        {formatStat(q.stars_week)} stars and {formatStat(q.forks_week)} forks this week,{" "}
        {per(ratio)}. Fast-growing repos usually get {per(q.typical_ratio)}. Bought stars rarely
        come with forks, so a big gap is a warning sign, not proof. (GitHub stopped publishing who
        starred a repo in June 2026, so this is the check that remains.)
      </p>
    </div>
  );
}
