"use client";

/** Leaderboard entries and category cards. */
import Link from "next/link";
import type { RepoCard, StarCheck, CategoryMomentum } from "@/lib/types";
import { formatCount, formatDelta } from "@/lib/utils";
import { WatchButton } from "@/components/shared/WatchButton";
import { StarFlag } from "@/components/shared/Signals";
import { Sparkline } from "@/components/shared/Sparkline";

/** ▲3 / ▼2 / NEW compared with yesterday's rank on the daily-gain board. */
function RankMove({ rank, prev }: { rank: number; prev: number | null | undefined }) {
  if (prev === undefined) return null; // API without rank history
  if (prev === null) return <span className="move new">new</span>;
  const d = prev - rank;
  if (d === 0) return <span className="move">–</span>;
  return <span className={`move ${d > 0 ? "up" : "dn"}`}>{d > 0 ? `▲${d}` : `▼${-d}`}</span>;
}

export function LeaderEntry({
  rank,
  repo,
  spark,
  check,
}: {
  rank: number;
  repo: RepoCard;
  spark?: number[];
  check?: StarCheck;
}) {
  return (
    <Link className="lentry compact" href={`/repos/${repo.id}`}>
      <div className="rk">
        {rank}
        <RankMove rank={rank} prev={repo.prev_rank} />
      </div>
      <div>
        <div className="nm">{repo.name}</div>
        <div className="ds">
          {repo.language ?? "—"} <StarFlag check={check} />
        </div>
      </div>
      <div className="rt rtwatch">
        <span className="lspark">
          <Sparkline values={spark ?? []} width={56} height={20} color="var(--gain)" />
        </span>
        <div>
          <div
            className="gv"
            style={repo.stars_gained_today ? undefined : { color: "var(--dim2)" }}
          >
            {repo.stars_gained_today ? formatDelta(repo.stars_gained_today) : "—"}
          </div>
          <div className="gl">today</div>
        </div>
        <WatchButton
          variant="icon"
          repo={{
            id: repo.id,
            full_name: repo.full_name,
            name: repo.name,
            language: repo.language,
            momentum_score: repo.momentum_score,
            stars_gained_week: repo.stars_gained_week,
          }}
        />
      </div>
    </Link>
  );
}

export function CategoryCard({ c }: { c: CategoryMomentum }) {
  const status = (c.radar_status ?? "stable") as "rising" | "stable" | "declining";
  return (
    <Link className="cat" href={`/trends/${c.category.slug}`}>
      <div className="cn">{c.category.name}</div>
      <div className="cs">
        <span className={`pill ${status}`}>{status}</span>
        <span>{formatCount(c.repo_count)} repos</span>
      </div>
      <div className="score">{Math.round(c.momentum_score)}</div>
      <div className="sub" style={c.stars_gained_week ? undefined : { color: "var(--dim2)" }}>
        {c.stars_gained_week ? `${formatDelta(c.stars_gained_week)} stars / wk` : "— stars / wk"}
      </div>
      <div className="bar">
        <i style={{ width: `${Math.min(100, Math.round(c.momentum_score))}%` }} />
      </div>
    </Link>
  );
}
