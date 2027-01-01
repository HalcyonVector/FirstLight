"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { getCalls, getSpikes } from "@/lib/api";
import type { CallsResponse, ExplainedSpike } from "@/lib/types";
import { shortName } from "@/lib/sky";
import { useSky } from "@/hooks/useSky";
import { formatCount, formatStat } from "@/lib/utils";
import { spikeCauseLine } from "@/lib/markers";
import { shortDate } from "@/components/shared/Charts";

const DAY = 86_400_000;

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

/** How a call is made, each step with today's example. */
export function Method({ initialSpikes }: { initialSpikes: ExplainedSpike[] | null }) {
  const sky = useSky().data;
  const { data: calls } = useQuery({ queryKey: ["calls"], queryFn: getCalls, retry: false });
  const { data: spikes } = useQuery({
    queryKey: ["spikes", 7],
    queryFn: () => getSpikes(7),
    initialData: initialSpikes ? { spikes: initialSpikes } : undefined,
    initialDataUpdatedAt: 0,
    retry: false,
  });
  const rec = calls?.record;
  const done = rec ? rec.hits + rec.misses : 0;
  const newest = [...(calls?.calls ?? [])]
    .filter((c) => c.status === "open")
    .sort((a, b) => b.called_on.localeCompare(a.called_on) || b.accel - a.accel)[0];
  const spike = spikes?.spikes?.find((s) => s.causes.length > 0);
  const due = firstResultBy(calls);

  return (
    <section className="method" aria-labelledby="method-title">
      <h2 id="method-title">How a call is made</h2>
      <ol>
        <li>
          <Link href="/repositories">
            <h3>Measure</h3>
            <p>
              Stars, forks, commits and releases, every six hours. Growth counts, size doesn&apos;t.
            </p>
            <strong>
              {sky?.total ? `${formatCount(sky.total)} repositories tracked` : "Collecting"}
            </strong>
          </Link>
        </li>
        <li>
          <Link href={newest ? `/repos/${newest.id}` : "/breakouts"}>
            <h3>Call</h3>
            <p>A small, young repo speeds up to at least 2.5 times its own weekly pace.</p>
            <strong>
              {newest
                ? `${shortName(newest.full_name)} at ${newest.accel.toFixed(1)}× its pace`
                : "No open calls"}
            </strong>
          </Link>
        </li>
        <li>
          <Link href={spike ? `/repos/${spike.id}` : "/this-week"}>
            <h3>Explain</h3>
            <p>Match each jump to a release or a post on Hacker News, Lobsters or Bluesky.</p>
            <strong>
              {spike
                ? `${spike.name} +${formatStat(spike.gain)}: ${spikeCauseLine(spike)}`
                : "No explained jumps this week"}
            </strong>
          </Link>
        </li>
        <li>
          <Link href="/breakouts">
            <h3>Score</h3>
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
        </li>
      </ol>
    </section>
  );
}
