import { useQuery } from "@tanstack/react-query";
import { fetchSky } from "@/lib/sky-data";
import type { SkyData } from "@/lib/sky";

export function useSky(initial?: SkyData | null) {
  return useQuery({
    queryKey: ["sky"],
    queryFn: fetchSky,
    initialData: initial ?? undefined,
    initialDataUpdatedAt: 0, // may be an old cached response, so always check once in the browser
    staleTime: 5 * 60_000,
    retry: false,
  });
}
