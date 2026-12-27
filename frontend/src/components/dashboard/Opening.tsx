"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCalls, getSpikes } from "@/lib/api";
import type { CallsResponse, ExplainedSpike } from "@/lib/types";
import { shortName, toSkyCalls, type SkyData } from "@/lib/sky";
import { useSky } from "@/hooks/useSky";
import { formatCount, formatStat } from "@/lib/utils";
import { spikeCauseLine } from "@/lib/markers";
import { shortDate } from "@/components/shared/Charts";
import { StarSky, horizonShare } from "@/components/shared/StarSky";

const DAY = 86_400_000;
const NO_SKY: SkyData = { points: [], total: 0 };

/** The day the oldest open call runs out of time, so a visitor knows when to come back. */
export function firstResultBy(data: CallsResponse | undefined): string | null {
  const first = (data?.calls ?? [])
    .filter((c) => c.status === "open")
    .map((c) => c.called_on)
    .sort()[0];
  if (!first || !data) return null;
  return shortDate(
    new Date(new Date(first).getTime() + data.record.window_days * DAY).toISOString().slice(0, 10),
  );
}

/** What FirstLight is, shown with today's data: the question, the star map, and the four-step method. */
export function Opening({
  initialSky,
  initialCalls,
  initialSpikes,
}: {
  initialSky: SkyData | null;
  initialCalls: CallsResponse | null;
  initialSpikes: ExplainedSpike[] | null;
}) {
  const sky = useSky(initialSky).data ?? NO_SKY;
  const { data: calls } = useQuery({
    queryKey: ["calls"],
    queryFn: getCalls,
    initialData: initialCalls ?? undefined,
    initialDataUpdatedAt: 0, // may be an old cached response, so always check once in the browser
    staleTime: 5 * 60_000,
    retry: false,
  });
  const { data: spikes } = useQuery({
    queryKey: ["spikes", 7],
    queryFn: () => getSpikes(7),
    initialData: initialSpikes ? { spikes: initialSpikes } : undefined,
    initialDataUpdatedAt: 0, // may be an old cached response, so always check once in the browser
    staleTime: 5 * 60_000,
    retry: false,
  });
  const skyCalls = useMemo(() => toSkyCalls(calls?.calls ?? []), [calls]);
  const horizon = useMemo(() => horizonShare(sky.points, skyCalls), [sky.points, skyCalls]);
  const rec = calls?.record;
  const done = rec ? rec.hits + rec.misses : 0;
  const newest = [...(calls?.calls ?? [])]
    .filter((c) => c.status === "open")
    .sort((a, b) => b.called_on.localeCompare(a.called_on) || b.accel - a.accel)[0];
  const spike = spikes?.spikes?.find((s) => s.causes.length > 0);
  const due = firstResultBy(calls);
  const total = formatCount(sky.total);

  return (
    <>
      <section className="opening">
        <div
          className="openinggrid"
          style={{ ["--horizon" as string]: `${(horizon * 100).toFixed(2)}%` }}
        >
          <div className="openingtext">
            <h1>Which GitHub projects are about to break out?</h1>
            <div className="openingbody">
              <p>
                FirstLight measures {sky.total ? total : "thousands of"} repositories every six
                hours, finds small ones growing much faster than they usually do, and calls them
                before they reach the weekly top {rec?.hit_rank ?? 100}. Every call is dated, and
                scored in public.
              </p>
              <div className="openingacts">
                <Link className="btnmain" href="/breakouts">
                  {rec?.open ? `See the ${rec.open} open calls` : "See the breakout calls"}
                </Link>
                <Link className="btnquiet" href="/repositories">
                  Browse every repository
                </Link>
              </div>
            </div>
          </div>
          <StarSky points={sky.points} calls={skyCalls} />
        </div>
      </section>

      <section className="method" aria-label="How FirstLight works">
        <Link href="/repositories">
          <h2>Measure</h2>
          <p>
            Stars, forks, commits and releases, every six hours. Growth counts, size doesn&apos;t.
          </p>
          <strong>{sky.total ? `${total} repositories tracked` : "Collecting"}</strong>
        </Link>
        <Link href={newest ? `/repos/${newest.id}` : "/breakouts"}>
          <h2>Call</h2>
          <p>A small, young repo speeds up to at least 2.5 times its own weekly pace.</p>
          <strong>
            {newest
              ? `${shortName(newest.full_name)} at ${newest.accel.toFixed(1)}× its pace`
              : "No open calls"}
          </strong>
        </Link>
        <Link href={spike ? `/repos/${spike.id}` : "/this-week"}>
          <h2>Explain</h2>
          <p>Match each jump to a release or a post on Hacker News, Lobsters or Bluesky.</p>
          <strong>
            {spike
              ? `${spike.name} +${formatStat(spike.gain)}: ${spikeCauseLine(spike)}`
              : "No explained jumps this week"}
          </strong>
        </Link>
        <Link href="/breakouts">
          <h2>Score</h2>
          <p>
            Within {rec?.window_days ?? 30} days the repo either makes the weekly top{" "}
            {rec?.hit_rank ?? 100} or it counts as a miss.
          </p>
          <strong>
            {done
              ? `${rec!.hits} of ${done} came true`
              : due
                ? `First results by ${due}`
                : "Nothing to score yet"}
          </strong>
        </Link>
      </section>
    </>
  );
}
