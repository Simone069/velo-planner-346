import { messiness, removeDetours } from "./clean";
import type { Route } from "./types";

export type RouteFetcher = (lengthM: number, seed: number) => Promise<Route>;

const DIRECTIONS = 3;
const CORRECTIONS = 3;
const TOLERANCE = 0.05;
// Stop refining after this long so the request finishes before the host kills it.
const TIME_BUDGET_MS = 30_000;

const isFatal = (error: unknown) => error instanceof Error && "fatal" in error && Boolean(error.fatal);

/**
 * Tries several directions, keeps the tidiest shape, then corrects the requested
 * length until the cleaned route is close to the target.
 */
export async function generateBest(
  targetM: number,
  seed: number,
  fetchRoute: RouteFetcher,
): Promise<Route> {
  const started = Date.now();
  const off = (r: Route) => Math.abs(r.distanceM - targetM) / targetM;
  // Distance comes first: more than 8 percent off loses against any route that is not.
  const score = (r: Route) => messiness(r.coordinates) + off(r) + (off(r) > 0.08 ? 1 + off(r) * 5 : 0);
  const attempt = async (lengthM: number, s: number) => removeDetours(await fetchRoute(Math.round(lengthM), s));

  const seeds = Array.from({ length: DIRECTIONS }, (_, i) => seed + i);
  const tries = await Promise.allSettled(seeds.map((s) => attempt(targetM, s)));
  const found = tries.flatMap((t, i) => (t.status === "fulfilled" ? [{ route: t.value, seed: seeds[i] }] : []));
  if (!found.length) throw (tries[0] as PromiseRejectedResult).reason;

  // Shape decides the direction, as the length can still be corrected.
  const shape = (r: Route) => messiness(r.coordinates) + off(r) * 0.3;
  const chosen = found.reduce((a, b) => (shape(b.route) < shape(a.route) ? b : a));
  let best = found.reduce((a, b) => (score(b.route) < score(a.route) ? b : a)).route;

  let last = chosen.route;
  let requestM = targetM;
  for (let i = 0; i < CORRECTIONS; i++) {
    if (off(best) <= TOLERANCE || Date.now() - started > TIME_BUDGET_MS) break;
    requestM = Math.min(Math.max(requestM * (targetM / last.distanceM), targetM * 0.4), targetM * 1.8);
    try {
      last = await attempt(requestM, chosen.seed);
      if (score(last) < score(best)) best = last;
    } catch (error) {
      if (isFatal(error)) break;
    }
  }
  return best;
}
