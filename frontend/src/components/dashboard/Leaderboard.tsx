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
  share,
}: {
  rank: number;
  repo: RepoCard;
  spark?: number[];
  check?: StarCheck;
  /** Side of its square, from 0 to 1. */
  share: number;
}) {
  return (
    <Link className="lentry compact" href={`/repos/${repo.id}`}>
      <i className="sizesquare" style={{ ["--s" as string]: share.toFixed(3) }} />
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

/** A topic as a square whose area follows the stars it gained this week. */
export function CategoryCard({ c, share }: { c: CategoryMomentum; share: number }) {
  return (
    <Link
      className={`cat ${c.radar_status ?? "stable"}`}
      href={`/trends/${c.category.slug}`}
      style={{ ["--s" as string]: share.toFixed(3) }}
    >
      <i className="sizesquare" />
      <span className="cn">{c.category.name}</span>
      <span>
        {c.stars_gained_week ? `${formatDelta(c.stars_gained_week)} stars` : "no weekly count yet"}
      </span>
      <span>{formatCount(c.repo_count)} repos</span>
      <span>
        momentum {Math.round(c.momentum_score)}, {c.radar_status ?? "stable"}
      </span>
    </Link>
  );
}
