import type { Route } from "./types";

export type RoundTripFetcher = (lengthM: number, seed: number) => Promise<Route>;

const TOLERANCE = 0.05;
const MAX_ATTEMPTS = 4;
const API_MAX_M = 100_000;

/**
 * openrouteservice treats the round trip length as a preference, so results can
 * be far off. Correct the requested length proportionally and keep the closest.
 */
export async function generateClosest(
  targetM: number,
  seed: number,
  fetchRoundTrip: RoundTripFetcher,
): Promise<Route> {
  let requestM = targetM;
  let best: Route | null = null;
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    // After two tries on one direction, look in another one.
    const attemptSeed = seed + Math.floor(attempt / 2) * 17;
    try {
      const route = await fetchRoundTrip(Math.round(requestM), attemptSeed);
      if (!best || Math.abs(route.distanceM - targetM) < Math.abs(best.distanceM - targetM)) {
        best = route;
      }
      if (Math.abs(route.distanceM - targetM) / targetM <= TOLERANCE) break;
      const corrected = requestM * (targetM / route.distanceM);
      requestM = Math.min(Math.max(corrected, targetM * 0.4), targetM * 1.6, API_MAX_M);
    } catch (error) {
      lastError = error;
      // Quota and configuration errors will not get better by retrying.
      if (error instanceof Error && "fatal" in error && error.fatal) break;
    }
  }

  if (!best) throw lastError;
  return best;
}
