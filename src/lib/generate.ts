import { messiness, removeDetours } from "./clean";
import type { Route } from "./types";

export type RouteFetcher = (lengthM: number, seed: number) => Promise<Route>;

const DIRECTIONS = 3;
// With a climbing wish, more directions give more chances to find hills of the right size.
const DIRECTIONS_FOR_CLIMB = 5;
const CORRECTIONS = 3;
const TOLERANCE = 0.05;
// Stop refining after this long so the request finishes before the host kills it.
const TIME_BUDGET_MS = 30_000;

const isFatal = (error: unknown) => error instanceof Error && "fatal" in error && Boolean(error.fatal);

export interface GenerateOptions {
  /** Metres of climbing the rider wants, about. Routes that climb about this much win. */
  ascentM?: number | null;
}

/**
 * Tries several directions, keeps the tidiest shape, then corrects the requested
 * length until the cleaned route is close to the target. With a climbing wish the
 * direction whose hills fit best wins.
 */
export async function generateBest(
  targetM: number,
  seed: number,
  fetchRoute: RouteFetcher,
  { ascentM = null }: GenerateOptions = {},
): Promise<Route> {
  const started = Date.now();
  const off = (r: Route) => Math.abs(r.distanceM - targetM) / targetM;
  // Distance comes first: more than 8 percent off loses against any route that is not.
  // 0 when the climb is what was asked for, 1 when it is far off (or unknown, which counts as no wish).
  const climbOff = (r: Route) =>
    ascentM === null || r.ascentM === null ? 0 : Math.min(1, Math.abs(r.ascentM - ascentM) / Math.max(ascentM, 150));
  const score = (r: Route) =>
    messiness(r.coordinates) + off(r) + (off(r) > 0.08 ? 1 + off(r) * 5 : 0) + climbOff(r) * 0.6;
  const attempt = async (lengthM: number, s: number) => removeDetours(await fetchRoute(Math.round(lengthM), s));

  const directions = ascentM === null ? DIRECTIONS : DIRECTIONS_FOR_CLIMB;
  const seeds = Array.from({ length: directions }, (_, i) => seed + i);
  const tries = await Promise.allSettled(seeds.map((s) => attempt(targetM, s)));
  const found = tries.flatMap((t, i) => (t.status === "fulfilled" ? [{ route: t.value, seed: seeds[i] }] : []));
  if (!found.length) throw (tries[0] as PromiseRejectedResult).reason;

  // Shape decides the direction, as the length can still be corrected.
  const shape = (r: Route) => messiness(r.coordinates) + off(r) * 0.3 + climbOff(r) * 0.6;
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
