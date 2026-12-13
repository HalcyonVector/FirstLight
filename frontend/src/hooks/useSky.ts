import { useQuery } from "@tanstack/react-query";
import { fetchSky } from "@/lib/sky-data";
import type { SkyData } from "@/lib/sky";

export function useSky(initial?: SkyData | null) {
  return useQuery({
    queryKey: ["sky"],
    queryFn: fetchSky,
    initialData: initial ?? undefined,
    staleTime: 5 * 60_000,
    retry: false,
  });
}
