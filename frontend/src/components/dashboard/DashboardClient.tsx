"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { getDashboard } from "@/lib/api";
import type { DashboardData, CallsResponse, ExplainedSpike } from "@/lib/types";
import type { SkyData } from "@/lib/sky";
import { formatDelta } from "@/lib/utils";
import { useStarChecks, AskBox } from "@/components/shared/Signals";
import { Opening } from "@/components/dashboard/Opening";
import { useSparklines } from "@/hooks/useSparklines";
import { Clip, DashboardSkeleton, EmptyState } from "./DashboardParts";
import {
  CallsBox,
  LeadStory,
  ShippedBox,
  Story,
  UpdatedAt,
  WhyTheyJumped,
} from "./DashboardStories";
import { CategoryCard, LeaderEntry } from "./Leaderboard";

interface Props {
  initialData: DashboardData | null;
  sky: SkyData | null;
  calls: CallsResponse | null;
  spikes: ExplainedSpike[] | null;
}

export function DashboardClient({ initialData, sky, calls, spikes }: Props) {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: getDashboard,
    initialData: initialData ?? undefined,
    // Next's fetch cache gives the first visitor after a quiet spell the last response it
    // stored, however old. Dating it by its own timestamp makes the browser fetch current data.
    initialDataUpdatedAt: initialData ? Date.parse(initialData.generated_at) : undefined,
    staleTime: 5 * 60_000,
  });

  const week = data?.top_gaining_week ?? [];
  const today = data?.top_gaining_today ?? [];
  const hasVelocity = week.some((r) => r.stars_gained_week > 0);
  // Before there is any velocity (fresh database), lead with the biggest repo instead.
  const ranked = hasVelocity ? week : [...week].sort((a, b) => b.latest_stars - a.latest_stars);
  const lead = ranked[0];
  const tier2 = ranked.slice(1, 4);
  const cats = data?.trending_categories ?? [];
  const aiEco = data?.ai_ecosystem ?? [];
  const sparks = useSparklines([...today.slice(0, 8), ...tier2].map((r) => r.id));
  const checks = useStarChecks([...today.slice(0, 8), ...tier2].map((r) => r.id));

  return (
    <div>
      <Opening initialSky={sky} initialCalls={calls} initialSpikes={spikes} />
      <AskBox />
      {isLoading && !data ? (
        <DashboardSkeleton />
      ) : (
        <>
          {lead ? (
            <section className="front">
              <LeadStory repo={lead} hasVelocity={hasVelocity} />
              <aside className="side frontside">
                <div className="sidehead">
                  <h3>Hottest today</h3>
                  <span className="pg">▲▼ vs yesterday</span>
                </div>
                <Clip count={Math.min(today.length, 8)} limit={5} label="today">
                  {today.slice(0, 8).map((r, i) => (
                    <LeaderEntry
                      key={r.id}
                      rank={i + 1}
                      repo={r}
                      spark={sparks[String(r.id)]}
                      check={checks[String(r.id)]}
                    />
                  ))}
                </Clip>
              </aside>
            </section>
          ) : (
            <EmptyState />
          )}

          {tier2.length > 0 && (
            <>
              <div className="rulehead">
                Also rising this week <span className="meta">by stars gained</span>
              </div>
              <div className="tier2">
                {tier2.map((r, i) => (
                  <Story key={r.id} repo={r} rank={i + 2} spark={sparks[String(r.id)]} />
                ))}
              </div>
            </>
          )}

          <WhyTheyJumped />

          <div className="cols">
            <CallsBox />
            <ShippedBox />
          </div>

          <div className="rulehead">
            Category momentum <span className="meta">composite velocity · 0–100</span>
          </div>
          <Clip className="catgrid" count={cats.length} limit={4} label="categories">
            {cats.map((c) => (
              <CategoryCard key={c.category.id} c={c} />
            ))}
          </Clip>

          {aiEco.length > 0 && (
            <>
              <div className="rulehead">
                AI ecosystem <span className="meta">agents · llm · inference</span>
              </div>
              <Clip count={aiEco.length} limit={5} label="AI repos">
                {aiEco.map((r) => (
                  <Link key={r.id} className="mini" href={`/repos/${r.id}`}>
                    <span className="mn">{r.full_name}</span>
                    <span className="mg">{formatDelta(r.stars_gained_week)}</span>
                  </Link>
                ))}
              </Clip>
            </>
          )}

          <div className="foot">
            <div className="fb">
              First<span style={{ color: "var(--ember)" }}>Light</span>
            </div>
            <div className="fm" suppressHydrationWarning>
              {data?.snapshot_days
                ? `${data.snapshot_days} daily snapshot${data.snapshot_days === 1 ? "" : "s"}${
                    data.data_since
                      ? ` since ${new Date(data.data_since).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
                      : ""
                  }`
                : "Data collecting…"}
              {data?.generated_at && <UpdatedAt iso={data.generated_at} />}
              {" · "}
              <Link href="/rss.xml">RSS</Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
