import { detourWaypoints, distanceKm, loopWaypoints, simplify } from "./geo";
import { generateClosest } from "./generate";
import { ROUND_TRIP_MAX_M, type LngLat, type Route } from "./types";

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
): Promise<Route> {
  let route: Route;
  // An end point next to the start is simply a loop.
  if (!end || distanceKm(start, end) < 0.3) {
    route =
      targetM <= ROUND_TRIP_MAX_M
        ? await generateClosest(targetM, seed, (l, s) => router.roundTrip(start, l, s), ROUND_TRIP_MAX_M)
        : await generateClosest(targetM, seed, (l, s) => router.through(loopWaypoints(start, l, s)));
  } else {
    const direct = await router.through([start, end]);
    // Nothing shorter than the direct way exists; otherwise add a detour.
    route =
      direct.distanceM >= targetM * 0.95
        ? direct
        : await generateClosest(targetM, seed, (l, s) => router.through(detourWaypoints(start, end, l, s)));
    if (Math.abs(direct.distanceM - targetM) < Math.abs(route.distanceM - targetM)) route = direct;
  }
  return { ...route, coordinates: simplify(route.coordinates, MAX_POINTS) };
}

/** The plain way from start to end, for showing its length before any detour is asked for. */
export async function directRoute(router: Router, start: LngLat, end: LngLat): Promise<Route> {
  const route = await router.through([start, end]);
  return { ...route, coordinates: simplify(route.coordinates, MAX_POINTS) };
}
