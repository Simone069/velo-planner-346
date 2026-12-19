import { router, ServiceError } from "@/lib/ors";
import { directRoute, planRoute } from "@/lib/plan";
import { rateLimited } from "@/lib/rate-limit";
import { MAX_CLIMB_M, MAX_KM, MAX_STOPS, MIN_KM, type LngLat } from "@/lib/types";

export const maxDuration = 60;

const isPoint = (lng: unknown, lat: unknown) =>
  Number.isFinite(lng) && Math.abs(lng as number) <= 180 &&
  Number.isFinite(lat) && Math.abs(lat as number) <= 90;

/** Reads a list of {lng, lat} stops; null when it is not one (or has too many). */
function readStops(value: unknown): LngLat[] | null {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > MAX_STOPS) return null;
  const points: LngLat[] = [];
  for (const stop of value) {
    if (!isPoint(stop?.lng, stop?.lat)) return null;
    points.push([stop.lng, stop.lat]);
  }
  return points;
}

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (rateLimited(request, "route", 10)) return fail("Too many requests. Wait a minute and try again.", 429);

  const body = await request.json().catch(() => null);
  const { lng, lat, end, distanceKm, seed, direct, climbM } = body ?? {};
  const stops = readStops(body?.stops);
  const endPoint: LngLat | null = end && isPoint(end.lng, end.lat) ? [end.lng, end.lat] : null;

  // The plain way through the points: its length is what the distance field shows.
  if (direct === true) {
    if (!isPoint(lng, lat) || stops === null || (!endPoint && !stops.length)) {
      return fail("Choose a start point and an end point or a stop.", 400);
    }
    try {
      return Response.json({ route: await directRoute(router, [lng, lat], endPoint, stops) });
    } catch (error) {
      if (error instanceof ServiceError) return fail(error.message, error.status);
      console.error(error);
      return fail("The route could not be generated. Try again.", 500);
    }
  }

  // Say which value is wrong: a general message hides the real cause.
  if (!isPoint(lng, lat) || (end != null && !isPoint(end.lng, end.lat))) return fail("Choose a start point.", 400);
  if (stops === null) return fail(`Use up to ${MAX_STOPS} stops, each with a position.`, 400);
  if (!Number.isFinite(distanceKm) || distanceKm < MIN_KM || distanceKm > MAX_KM) {
    return fail(`Choose a distance from ${MIN_KM} to ${MAX_KM} km.`, 400);
  }
  if (climbM != null && !(Number.isFinite(climbM) && climbM >= 0 && climbM <= MAX_CLIMB_M)) {
    return fail(`Choose climbing from 0 to ${MAX_CLIMB_M} m.`, 400);
  }
  if (!Number.isInteger(seed) || seed < 0 || seed >= 1_000_000) return fail("The request was not valid.", 400);

  try {
    const route = await planRoute(router, [lng, lat], endPoint, distanceKm * 1000, seed, {
      stops: stops ?? [],
      ascentM: climbM ?? null,
    });
    return Response.json({ route });
  } catch (error) {
    if (error instanceof ServiceError) return fail(error.message, error.status);
    console.error(error);
    return fail("The route could not be generated. Try again.", 500);
  }
}
