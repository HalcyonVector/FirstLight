"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { getCalls } from "@/lib/api";
import type { CallsResponse } from "@/lib/types";
import type { SkyData } from "@/lib/sky";
import { useSky } from "@/hooks/useSky";
import { formatCount } from "@/lib/utils";
import { CallGrid } from "./CallGrid";

const NO_SKY: SkyData = { points: [], total: 0 };

/** What FirstLight is, shown with today's data: the question, and a month of its latest calls. */
export function Opening({
  initialSky,
  initialCalls,
}: {
  initialSky: SkyData | null;
  initialCalls: CallsResponse | null;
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
  const rec = calls?.record;
  const done = rec ? rec.hits + rec.misses : 0;
  const total = formatCount(sky.total);

  return (
    <section className="opening">
      <div className="openinggrid">
        <div className="openingtext">
          <h1>Which GitHub projects are about to break out?</h1>
          <div className="openingbody">
            <p>
              FirstLight checks {sky.total ? total : "thousands of"} GitHub projects every six
              hours. When a small one starts growing far faster than it usually does, it calls it,
              then scores the call in public.
              {done > 0 && ` So far ${rec!.hits} of ${done} settled calls came true.`}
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
        <CallGrid calls={calls?.calls ?? []} />
      </div>
    </section>
  );
}
