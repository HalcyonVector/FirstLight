"use client";

/** The lead story, the calls, new releases and why repos jumped. */
import Link from "next/link";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRepository, getRepositoryMetrics, getCalls, getDigest, getSpikes } from "@/lib/api";
import type { RepoCard } from "@/lib/types";
import { formatStat, formatDelta, relativeTime } from "@/lib/utils";
import { AreaChart, shortDate } from "@/components/shared/Charts";
import { LifecycleChip, OddsChip } from "@/components/shared/Signals";
import { releaseMarkers, spikeMarkers, spikeCauseLine, CAUSE_LABEL } from "@/lib/markers";
import { Sparkline } from "@/components/shared/Sparkline";

/** Date and time in the reader's own zone, so it is only filled in once in the browser. */
export function UpdatedAt({ iso }: { iso: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    setText(
      new Date(iso).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
    );
  }, [iso]);
  return text ? <> · updated {text}</> : null;
}

/** The front-page lead: biggest mover of the week, written up from its AI analysis. */
export function LeadStory({ repo, hasVelocity }: { repo: RepoCard; hasVelocity: boolean }) {
  const { data: detail } = useQuery({
    queryKey: ["repo", repo.id],
    queryFn: () => getRepository(repo.id),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const { data: metrics, isPending: chartPending } = useQuery({
    queryKey: ["repo-metrics", repo.id, "30d"],
    queryFn: () => getRepositoryMetrics(repo.id, "30d"),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const insight = detail?.latest_insight;
  const daily = metrics?.daily ?? [];
  const why = (detail?.spikes ?? []).find((s) => s.causes.length > 0);
  const whyLink = why?.causes[0]?.url;

  return (
    <article className="leadstory">
      <div className="kicker" style={{ marginTop: 26 }}>
        Lead story · {hasVelocity ? "this week's biggest mover" : "most starred"}
      </div>
      {/* Hold the chart's space while it loads, so the headline doesn't jump down when it arrives. */}
      {chartPending ? (
        <div className="leadchart top chartwait" aria-busy="true" />
      ) : (
        daily.length > 2 && (
          <div className="leadchart top">
            <AreaChart
              values={daily.map((d) => d.stars_total)}
              labels={daily.map((d) => shortDate(d.date))}
              markers={[
                ...releaseMarkers(daily, detail?.releases ?? []),
                ...spikeMarkers(daily, detail?.spikes ?? []),
              ]}
              height={180}
            />
          </div>
        )
      )}
      <h2 className="big">
        <Link href={`/repos/${repo.id}`}>{repo.name}</Link>{" "}
        <span className="ember">
          {hasVelocity
            ? `adds ${formatStat(repo.stars_gained_week)} stars in a week.`
            : "leads the board."}
        </span>
      </h2>
      <p className="standfirst">{repo.description ?? "No description provided."}</p>
      {why && (
        <a
          className="whyline"
          href={whyLink ?? `/repos/${repo.id}`}
          target={whyLink ? "_blank" : undefined}
          rel="noopener noreferrer"
        >
          <b>Why:</b> {spikeCauseLine(why)}
          {why.causes[0]?.kind !== "release" && <> &ldquo;{why.causes[0].title}&rdquo;</>} · +
          {formatStat(why.gain)} stars on {shortDate(why.date)}
        </a>
      )}
      <div className="byline">
        <LifecycleChip stage={detail?.lifecycle} />
        <span>{repo.full_name}</span>
        {repo.language && <span>{repo.language}</span>}
        <span>momentum {Math.round(repo.momentum_score)}</span>
        <span>{formatStat(repo.latest_stars)} stars</span>
      </div>
      <p className="drop">
        {insight?.why_growing ??
          (hasVelocity
            ? `${repo.full_name} gained ${formatStat(repo.stars_gained_week)} stars in the last seven days, more than any other repository we track.`
            : `${repo.full_name} has ${formatStat(repo.latest_stars)} stars. Weekly velocity appears after a second daily snapshot.`)}
      </p>
      {insight?.verdict && <div className="verdict">&ldquo;{insight.verdict}&rdquo;</div>}
      <Link className="readmore" href={`/repos/${repo.id}`}>
        Read the full analysis →
      </Link>
    </article>
  );
}

export function Story({ repo, rank, spark }: { repo: RepoCard; rank: number; spark?: number[] }) {
  return (
    <Link className="story" href={`/repos/${repo.id}`}>
      <div className="skick">
        No. {rank}
        {repo.language ? ` · ${repo.language}` : ""}
      </div>
      <h3>{repo.name}</h3>
      <p>{repo.verdict ?? repo.description ?? "No description provided."}</p>
      <div className="smeta">
        <span>
          <b>{formatDelta(repo.stars_gained_week)}</b> this week · momentum{" "}
          {Math.round(repo.momentum_score)}
        </span>
        <Sparkline values={spark ?? []} width={70} height={22} color="var(--gain)" />
      </div>
    </Link>
  );
}

export function CallsBox() {
  const { data } = useQuery({
    queryKey: ["calls"],
    queryFn: getCalls,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const open = (data?.calls ?? []).filter((c) => c.status === "open").slice(0, 5);
  const rec = data?.record;
  return (
    <div>
      <div className="rulehead">
        Breakout calls{" "}
        <Link className="meta" href="/breakouts">
          track record →
        </Link>
      </div>
      {rec && rec.hits + rec.misses > 0 && (
        <p className="callrec">
          <b>{rec.hits}</b> of {rec.hits + rec.misses} called repos reached the weekly top{" "}
          {rec.hit_rank}
          {rec.avg_lead_days != null && <>, on average {rec.avg_lead_days} days after the call</>}.
        </p>
      )}
      {open.length ? (
        open.map((c) => (
          <Link key={c.id} className="mini" href={`/repos/${c.id}`}>
            <span className="mn">{c.full_name}</span>
            {c.prob != null ? (
              <OddsChip prob={c.prob} />
            ) : (
              <span className="mg">{c.accel.toFixed(1)}× pace</span>
            )}
          </Link>
        ))
      ) : (
        <p className="emptyline">
          No open calls. Each refresh flags small repos whose weekly stars jump well above their own
          baseline, before they reach the top lists.
        </p>
      )}
    </div>
  );
}

export function ShippedBox() {
  const { data } = useQuery({
    queryKey: ["digest"],
    queryFn: getDigest,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const shipped = (data?.shipped ?? []).slice(0, 6);
  return (
    <div>
      <div className="rulehead">
        What shipped{" "}
        <Link className="meta" href="/this-week">
          this week →
        </Link>
      </div>
      {shipped.length ? (
        shipped.map((r) => (
          <Link key={`${r.id}-${r.tag}`} className="mini" href={`/repos/${r.id}`}>
            <span className="mn">{r.full_name}</span>
            <span className="reltag">{r.tag}</span>
            <span className="mg" style={{ color: "var(--dim2)", fontWeight: 400 }}>
              {relativeTime(r.published_at)}
            </span>
          </Link>
        ))
      ) : (
        <p className="emptyline">
          Releases from the top repositories show up here after the next refresh.
        </p>
      )}
    </div>
  );
}

/** This week's biggest star spikes that have a public trigger (Hacker News, a release). */
export function WhyTheyJumped() {
  const { data } = useQuery({
    queryKey: ["spikes", 7],
    queryFn: () => getSpikes(7),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const spikes = (data?.spikes ?? []).slice(0, 4);
  if (!spikes.length) return null;
  return (
    <>
      <div className="rulehead">
        Why they jumped <span className="meta">star spikes this week, and what set them off</span>
      </div>
      <div className="jumps">
        {spikes.map((s) => {
          const c = s.causes[0];
          return (
            <Link key={`${s.id}-${s.date}`} className="jump" href={`/repos/${s.id}`}>
              <div className="jg">+{formatStat(s.gain)}</div>
              <div className="jn">{s.full_name}</div>
              <div className="jc">
                <span className={`ck ${c.kind}`}>
                  {c.kind === "release"
                    ? "Release"
                    : `${CAUSE_LABEL[c.kind]} · ${formatStat(c.points ?? 0)} ${c.kind === "bluesky" ? "likes" : "pts"}`}
                </span>{" "}
                {c.title}
              </div>
              <div className="jd">
                {shortDate(s.date)} · usually {formatStat(s.baseline)}/day
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
