import { detourWaypoints, distanceKm, loopWaypoints, simplify } from "./geo";
import { removeDetours } from "./clean";
import { generateBest } from "./generate";
import { ROUND_TRIP_MAX_M, type LngLat, type Route } from "./types";

export interface PlanOptions {
  /** Places to ride through, in order, between the start and the end. */
  stops?: LngLat[];
  /** Metres of climbing the rider wants, about; null for no wish. */
  ascentM?: number | null;
}

export interface Router {
  roundTrip(start: LngLat, lengthM: number, seed: number): Promise<Route>;
  through(waypoints: LngLat[]): Promise<Route>;
}

const MAX_POINTS = 8000;

export async function planRoute(
  router: Router,
  start: LngLat,
  end: LngLat | null,
  targetM: number,
  seed: number,
  { stops = [], ascentM = null }: PlanOptions = {},
): Promise<Route> {
  if (stops.length) return finish(await planViaStops(router, start, stops, end, targetM, seed, ascentM));

  let route: Route;
  // An end point next to the start is simply a loop.
  if (!end || distanceKm(start, end) < 0.3) {
    try {
      route = await generateBest(targetM, seed, (l, s) => router.through(loopWaypoints(start, l, s)), { ascentM });
    } catch (error) {
      // Near lakes and mountains the waypoints may all fail; the service's own loop still can work.
      if (targetM > ROUND_TRIP_MAX_M || (error instanceof Error && "fatal" in error && error.fatal)) throw error;
      route = removeDetours(await router.roundTrip(start, targetM, seed));
    }
  } else {
    const direct = await router.through([start, end]);
    // Nothing shorter than the direct way exists; otherwise add a detour.
    route =
      direct.distanceM >= targetM * 0.95
        ? direct
        : await generateBest(targetM, seed, (l, s) => router.through(detourWaypoints(start, end, l, s)), { ascentM });
    if (Math.abs(direct.distanceM - targetM) < Math.abs(route.distanceM - targetM)) route = direct;
  }
  return finish(route);
}

/** Without an end point the ride returns to the start after the last stop. */
const throughPoints = (start: LngLat, stops: LngLat[], end: LngLat | null) => [start, ...stops, end ?? start];

/**
 * Rides through every stop in order. When the target is longer than the plain way,
 * the longest leg gets a detour, so the stops stay on the route.
 */
async function planViaStops(
  router: Router,
  start: LngLat,
  stops: LngLat[],
  end: LngLat | null,
  targetM: number,
  seed: number,
  ascentM: number | null,
): Promise<Route> {
  const via = throughPoints(start, stops, end);
  const direct = await router.through(via);
  if (direct.distanceM >= targetM * 0.95) return direct;

  const legs = via.slice(1).map((to, i) => distanceKm(via[i], to));
  const crow = legs.reduce((a, b) => a + b, 0);
  const longest = legs.indexOf(Math.max(...legs));
  // The share of the plain way that the longest leg makes up; the rest stays as it is.
  const legM = crow ? (direct.distanceM * legs[longest]) / crow : direct.distanceM;
  const restM = direct.distanceM - legM;

  const detour = (lengthM: number, s: number) => {
    const around = detourWaypoints(via[longest], via[longest + 1], Math.max(lengthM - restM, legM * 1.1), s);
    return router.through([...via.slice(0, longest), ...around, ...via.slice(longest + 2)]);
  };
  const route = await generateBest(targetM, seed, detour, { ascentM });
  return Math.abs(direct.distanceM - targetM) < Math.abs(route.distanceM - targetM) ? direct : route;
}

function finish({ ways: _, ...route }: Route): Route {
  return { ...route, coordinates: simplify(route.coordinates, MAX_POINTS) };
}

/** The plain way from start to end, for showing its length before any detour is asked for. */
export async function directRoute(
  router: Router,
  start: LngLat,
  end: LngLat | null,
  stops: LngLat[] = [],
): Promise<Route> {
  return finish(await router.through(end && !stops.length ? [start, end] : throughPoints(start, stops, end)));
}
