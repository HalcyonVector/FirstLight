"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { getRepository, getRepositoryMetrics, getStarHistory, getSimilarRepos } from "@/lib/api";
import { addRecentRepo } from "@/lib/recent";
import type { DailyMetric } from "@/lib/types";
import { getLanguageColor, relativeTime, formatStat, formatDelta } from "@/lib/utils";
import { parseCompetitors } from "@/lib/chart";
import { WatchButton } from "@/components/shared/WatchButton";
import { shortDate, AreaChart, BarChart } from "@/components/shared/Charts";
import { LifecycleChip } from "@/components/shared/Signals";
import { releaseMarkers, milestoneMarkers, spikeMarkers } from "@/lib/markers";
import { BadgeCopy, Metric, Releases, RepoSkeleton } from "./RepoParts";
import { CallNote, ScoreBreakdown } from "./ScorePanels";
import { AfterTheHype, StarCheck, WhyItJumped } from "./RepoStory";

type Range = "30d" | "90d" | "all";

export function RepoDetailClient({ id }: { id: number }) {
  const [range, setRange] = useState<Range>("90d");

  const {
    data: repo,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["repo", id],
    queryFn: () => getRepository(id),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const { data: metrics } = useQuery({
    queryKey: ["repo-metrics", id, range === "all" ? "90d" : range],
    queryFn: () => getRepositoryMetrics(id, range === "all" ? "90d" : range),
    staleTime: 5 * 60_000,
    retry: false,
    placeholderData: keepPreviousData,
  });

  // Lifetime stars come from GitHub's weekly history, fetched only when asked for.
  const {
    data: lifetime,
    isFetching: lifetimeLoading,
    isError: lifetimeError,
  } = useQuery({
    queryKey: ["star-history", id],
    queryFn: () => getStarHistory(id),
    enabled: range === "all",
    staleTime: 60 * 60_000,
    retry: false,
  });

  const { data: similar } = useQuery({
    queryKey: ["similar", id],
    queryFn: () => getSimilarRepos(id),
    staleTime: 5 * 60_000,
    retry: false,
  });

  useEffect(() => {
    if (repo) addRecentRepo({ id: repo.id, full_name: repo.full_name });
  }, [repo]);

  if (isLoading) return <RepoSkeleton />;
  if (isError || !repo) {
    return (
      <div className="fade-up">
        <Link className="crumb" href="/" style={{ display: "inline-block", marginTop: 34 }}>
          Back to the dashboard
        </Link>
        <div className="note">Repository not found, or the backend is unavailable.</div>
      </div>
    );
  }

  const daily: DailyMetric[] = metrics?.daily ?? [];
  const latestDaily = daily[daily.length - 1];
  const contributors = latestDaily?.contributors_count;
  const insight = repo.latest_insight;
  const competitors = parseCompetitors(insight?.competitors);

  const starsSeries = daily.map((d) => d.stars_total);
  const markers = [
    ...releaseMarkers(daily, repo.releases ?? []),
    ...milestoneMarkers(daily),
    ...spikeMarkers(daily, repo.spikes ?? []),
  ];
  const dayLabels = daily.map((d) => shortDate(d.date));
  const gainedDays = daily.slice(-30);

  // ── Hype vs. substance: is momentum backed by real dev activity, or just stars? ──
  const weekly = metrics?.weekly ?? [];
  const lastWeek = weekly[weekly.length - 1];
  const commitAct = lastWeek?.commit_activity ?? latestDaily?.commit_count_week ?? 0;
  const newContrib = lastWeek?.new_contributors ?? 0;
  const forkRatio = repo.latest_stars ? repo.latest_forks / repo.latest_stars : 0;
  const hasActivity = commitAct > 0 || newContrib > 0 || forkRatio > 0.04;
  const anomaly = repo.momentum_breakdown?.star_anomaly ?? false;
  const signal = anomaly
    ? { label: "Unusual star spike", cls: "warn" }
    : hasActivity
      ? { label: "Backed by activity", cls: "good" }
      : { label: "Star-driven", cls: "" };
  const signalWhy = [
    `${commitAct} commits this week`,
    `${newContrib} new contributors`,
    `${(forkRatio * 100).toFixed(1)}% fork-to-star ratio`,
    anomaly ? "large star jump with almost no fork, contributor or commit growth" : null,
  ]
    .filter(Boolean)
    .join(", ");

  const momentumSeries = weekly.map((w) => w.momentum_score);
  const weekLabels = weekly.map((w) => `Week of ${shortDate(w.week_start)}`);
  const githubUrl = `https://github.com/${repo.full_name}`;

  return (
    <div className="fade-up">
      <header className="pagehead rhero">
        <div className="crumb">
          <Link href="/">Dashboard</Link> / <Link href="/repositories">Repositories</Link>
        </div>
        <div className="rtitle">
          {/* GitHub serves owner avatars publicly; plain <img> avoids next/image remote config. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="ravatar"
            src={`https://github.com/${repo.owner}.png?size=96`}
            alt=""
            width={48}
            height={48}
            loading="lazy"
          />
          <h1>
            <span className="ow">{repo.owner} /</span> {repo.name}
          </h1>
        </div>
        <p className="rdesc">{repo.description ?? "No description provided."}</p>
        <div className="rmeta">
          {repo.language && (
            <span>
              <span className="langdot" style={{ background: getLanguageColor(repo.language) }} />
              {repo.language}
            </span>
          )}
          {repo.license && <span>{repo.license}</span>}
          {repo.github_created_at && (
            <span>Created {new Date(repo.github_created_at).getFullYear()}</span>
          )}
          {repo.last_synced_at && <span>Synced {relativeTime(repo.last_synced_at)}</span>}
          <LifecycleChip stage={repo.lifecycle} />
          {repo.categories[0] && (
            <Link className="aitag" href={`/trends/${repo.categories[0].slug}`}>
              {repo.categories[0].name}
            </Link>
          )}
          <span className={`signal ${signal.cls}`} title={signalWhy}>
            {signal.label}
          </span>
        </div>
        {repo.breakout_call && <CallNote call={repo.breakout_call} />}
        <p className="sigwhy">{signalWhy}</p>

        <div className="metrics">
          <Metric
            v={formatStat(repo.latest_stars)}
            d="Stars"
            chg={`${formatDelta(repo.stars_gained_week)} this week`}
            ember
          />
          <Metric v={formatStat(repo.latest_forks)} d="Forks" chg="" />
          <Metric v={contributors ? formatStat(contributors) : "—"} d="Contributors" chg="" />
          <Metric
            v={String(Math.round(repo.momentum_score))}
            d="Momentum"
            chg={`${formatDelta(repo.stars_gained_today)} today`}
            ember
          />
        </div>
      </header>

      <div className="chartcard herochart">
        <h4>
          <span>
            Stars over time
            <span className="legend">
              <i className="release" /> release <i className="milestone" /> milestone{" "}
              <i className="spike" /> spike
            </span>
          </span>
          <span className="rangetabs" role="group" aria-label="Chart range">
            {(["30d", "90d", "all"] as Range[]).map((r) => (
              <button
                key={r}
                className={`chip ${range === r ? "on" : ""}`}
                onClick={() => setRange(r)}
              >
                {r === "30d" ? "30 days" : r === "90d" ? "90 days" : "All time"}
              </button>
            ))}
          </span>
        </h4>
        {range === "all" ? (
          lifetime && lifetime.weeks.length > 2 ? (
            <>
              <AreaChart
                values={lifetime.weeks.map((w) => w.stars)}
                labels={lifetime.weeks.map((w) => `Week of ${shortDate(w.week)}`)}
                height={200}
              />
              {!lifetime.complete && (
                <p className="sigwhy">Showing the most recent {lifetime.weeks.length} weeks.</p>
              )}
            </>
          ) : (
            <div className="note" style={{ margin: 0 }}>
              {lifetimeLoading
                ? "Loading the full history from GitHub…"
                : lifetimeError
                  ? "Full history isn't available right now. Try 90 days, or check back later."
                  : "Not enough history yet."}
            </div>
          )
        ) : starsSeries.length > 2 ? (
          <AreaChart values={starsSeries} labels={dayLabels} markers={markers} height={200} />
        ) : (
          <div className="note" style={{ margin: 0 }}>
            Metrics will appear once daily snapshots accumulate.
          </div>
        )}
      </div>

      {(repo.spikes?.length ?? 0) > 0 && <WhyItJumped spikes={repo.spikes!} />}

      <div className="detailgrid">
        <div>
          <div className="chartcard">
            <h4>
              Daily stars gained <span>last {gainedDays.length} days</span>
            </h4>
            {gainedDays.length > 1 ? (
              <BarChart
                values={gainedDays.map((d) => d.stars_gained)}
                labels={gainedDays.map((d) => shortDate(d.date))}
                format={(v) => formatDelta(v)}
              />
            ) : (
              <div className="note" style={{ margin: 0 }}>
                No daily velocity recorded yet.
              </div>
            )}
          </div>
          <div className="chartcard" style={{ marginTop: 22 }}>
            <h4>
              Momentum over time <span>last {momentumSeries.length} weeks</span>
            </h4>
            {momentumSeries.length > 1 ? (
              <AreaChart values={momentumSeries} labels={weekLabels} format={(v) => v.toFixed(0)} />
            ) : (
              <div className="note" style={{ margin: 0 }}>
                Momentum history builds each week.
              </div>
            )}
          </div>
          {repo.momentum_breakdown && (
            <ScoreBreakdown b={repo.momentum_breakdown} score={repo.momentum_score} />
          )}
          {repo.hype && <AfterTheHype h={repo.hype} />}
          {repo.star_check && <StarCheck q={repo.star_check} />}
          {(repo.releases?.length ?? 0) > 0 && <Releases repo={repo} />}
        </div>

        <div className="insight">
          <div className="rulehead" style={{ marginTop: 0 }}>
            AI Analyst
            <span className="meta">
              {insight
                ? `${insight.model_used ?? "llm"}, written ${relativeTime(insight.generated_at)}`
                : "pending"}
            </span>
          </div>
          {insight ? (
            <>
              {insight.why_growing && (
                <>
                  <h4>Why it&apos;s growing</h4>
                  <p>{insight.why_growing}</p>
                </>
              )}
              {insight.what_it_solves && (
                <>
                  <h4>What it solves</h4>
                  <p>{insight.what_it_solves}</p>
                </>
              )}
              {insight.who_uses_it && (
                <>
                  <h4>Who uses it</h4>
                  <p>{insight.who_uses_it}</p>
                </>
              )}
              {insight.tech_stack && (
                <>
                  <h4>Under the hood</h4>
                  <p>{insight.tech_stack}</p>
                </>
              )}
              {insight.verdict && <div className="verdict">&ldquo;{insight.verdict}&rdquo;</div>}
              {competitors.length > 0 && (
                <>
                  <h4>Competitors / alternatives</h4>
                  <div className="compet">
                    {competitors.map((c) => (
                      <Link key={c} href={`/search?q=${encodeURIComponent(c)}`}>
                        {c}
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <p style={{ color: "var(--dim)" }}>
              No AI insight generated yet. Insights are written for the highest-momentum
              repositories on each refresh.
            </p>
          )}
          {repo.topics.length > 0 && (
            <>
              <h4>Topics</h4>
              <div className="compet">
                {repo.topics.slice(0, 8).map((t) => (
                  <Link key={t} href={`/search?q=${encodeURIComponent(t)}`}>
                    {t}
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {(similar?.similar?.length ?? 0) > 0 && (
        <>
          <div className="rulehead">
            Similar repositories <span className="meta">shared categories</span>
          </div>
          {similar!.similar.map((r, i) => (
            <Link key={r.id} className="lentry" href={`/repos/${r.id}`}>
              <div className="rk">{i + 1}</div>
              <div>
                <div className="nm">
                  {r.full_name}
                  {r.language && <span className="lang">{r.language}</span>}
                </div>
                <div className="ds">{r.description ?? "No description provided."}</div>
              </div>
              <div className="rt">
                <div className="gv">{formatDelta(r.stars_gained_week)}</div>
                <div className="gl">stars this week, {Math.round(r.momentum_score)}</div>
              </div>
            </Link>
          ))}
        </>
      )}

      <div className="actbar">
        <span className="abname">{repo.full_name}</span>
        <WatchButton
          repo={{
            id: repo.id,
            full_name: repo.full_name,
            name: repo.name,
            language: repo.language,
            momentum_score: repo.momentum_score,
            stars_gained_week: repo.stars_gained_week,
          }}
        />
        <Link className="watchbtn" href={`/compare?ids=${repo.id}`}>
          Compare with…
        </Link>
        {repo.homepage_url && (
          <a
            className="watchbtn hidesm"
            href={repo.homepage_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Homepage
          </a>
        )}
        <a className="watchbtn on" href={githubUrl} target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
      </div>

      <div className="foot">
        <div className="fb">{repo.full_name}</div>
        <div className="fm">
          {repo.last_synced_at
            ? `Last synced ${relativeTime(repo.last_synced_at)}`
            : "Not synced yet"}
          {", "}
          <BadgeCopy id={repo.id} />
        </div>
      </div>
    </div>
  );
}
