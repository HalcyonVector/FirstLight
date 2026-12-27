import type { Metadata } from "next";
import { BreakoutsClient } from "@/components/breakouts/BreakoutsClient";
import { getCalls } from "@/lib/api";
import { fetchSky } from "@/lib/sky-data";

export const metadata: Metadata = {
  title: "Breakout calls",
  description:
    "Small GitHub repositories flagged before they hit the top lists, with a public hit rate.",
};

export default async function BreakoutsPage() {
  // Fetched on the server so the map is there on first paint; the browser retries what fails.
  const [calls, sky] = await Promise.all([
    getCalls().catch(() => null),
    fetchSky().catch(() => null),
  ]);
  return <BreakoutsClient initialCalls={calls} initialSky={sky} />;
}
