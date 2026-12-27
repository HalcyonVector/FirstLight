import { getCalls, getDashboard, getSpikes } from "@/lib/api";
import { fetchSky } from "@/lib/sky-data";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "FirstLight: which GitHub projects are about to break out?" },
};

// Revalidate every 5 minutes
export const revalidate = 300;

const orNull = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

export default async function DashboardPage() {
  // Server-side fetch for initial paint. Any part that fails is retried in the browser.
  const [data, sky, calls, spikes] = await Promise.all([
    orNull(getDashboard()),
    orNull(fetchSky()),
    orNull(getCalls()),
    orNull(getSpikes(7)),
  ]);

  return (
    <DashboardClient initialData={data} sky={sky} calls={calls} spikes={spikes?.spikes ?? null} />
  );
}
