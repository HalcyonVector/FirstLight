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

/** One topic: a block whose area follows the stars it gained this week. On phones, a square and a row. */
function TopicBlock({ c, most }: { c: CategoryMomentum; most: number }) {
  const stars = c.stars_gained_week ?? 0;
  const status = c.radar_status ?? "stable";
  return (
    <Link
      className={`topic ${status}`}
      href={`/trends/${c.category.slug}`}
      style={{
        flexGrow: Math.max(stars, 1),
        ["--s" as string]: Math.sqrt(stars / most).toFixed(3),
      }}
    >
      <i className="sizesquare" />
      <span className="topicname">{c.category.name}</span>
      <span className="topicstars">{stars ? formatDelta(stars) : "no count yet"}</span>
      <span className="topicmeta">
        {formatCount(c.repo_count)} repos, momentum {Math.round(c.momentum_score)}, {status}
      </span>
    </Link>
  );
}

/** Where the week's stars went: two columns of two big topics, then the rest stacked. */
export function TopicBlocks({ topics }: { topics: CategoryMomentum[] }) {
  const ranked = [...topics].sort(
    (a, b) => (b.stars_gained_week ?? 0) - (a.stars_gained_week ?? 0),
  );
  const most = Math.max(1, ranked[0]?.stars_gained_week ?? 0);
  const columns = [ranked.slice(0, 2), ranked.slice(2, 4), ranked.slice(4)].filter((c) => c.length);
  return (
    <>
      <div className="topics">
        {columns.map((column) => (
          <div
            key={column[0].category.id}
            style={{
              flexGrow: column.reduce((sum, c) => sum + Math.max(c.stars_gained_week ?? 0, 1), 0),
            }}
          >
            {column.map((c) => (
              <TopicBlock key={c.category.id} c={c} most={most} />
            ))}
          </div>
        ))}
      </div>
      <p className="topickey">
        <span className="rising">Rising</span> <span className="stable">Stable</span>{" "}
        <span className="declining">Declining</span> Momentum runs from 0 to 100.
      </p>
    </>
  );
}
