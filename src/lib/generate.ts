import type { Route } from "./types";

export type RouteFetcher = (lengthM: number, seed: number) => Promise<Route>;

const TOLERANCE = 0.05;
const MAX_ATTEMPTS = 4;
// Stop refining after this long so the request finishes before the host kills it.
const TIME_BUDGET_MS = 30_000;

/**
 * Neither round trips nor waypoint routes hit a length exactly, so results can
 * be far off. Correct the requested length proportionally and keep the closest.
 */
export async function generateClosest(
  targetM: number,
  seed: number,
  fetchRoute: RouteFetcher,
  maxRequestM = Infinity,
): Promise<Route> {
  let requestM = targetM;
  let best: Route | null = null;
  let lastError: unknown;
  const started = Date.now();

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (best && Date.now() - started > TIME_BUDGET_MS) break;
    // After two tries on one direction, look in another one.
    const attemptSeed = seed + Math.floor(attempt / 2) * 17;
    try {
      const route = await fetchRoute(Math.round(requestM), attemptSeed);
      if (!best || Math.abs(route.distanceM - targetM) < Math.abs(best.distanceM - targetM)) {
        best = route;
      }
      if (Math.abs(route.distanceM - targetM) / targetM <= TOLERANCE) break;
      const corrected = requestM * (targetM / route.distanceM);
      requestM = Math.min(Math.max(corrected, targetM * 0.4), targetM * 1.6, maxRequestM);
    } catch (error) {
      lastError = error;
      // Quota and configuration errors will not get better by retrying.
      if (error instanceof Error && "fatal" in error && error.fatal) break;
    }
  }

  if (!best) throw lastError;
  return best;
}
