import { getRepositories } from "./api";
import { toSkyPoints, type SkyData } from "./sky";

/** The breakout target list: the 100 repos that gained the most stars this week. */
export async function fetchSky(): Promise<SkyData> {
  const res = await getRepositories({ sort: "stars_gained_week", limit: 100 });
  return { points: toSkyPoints(res.items), total: res.total };
}
