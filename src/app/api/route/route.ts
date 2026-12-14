import { router, ServiceError } from "@/lib/ors";
import { directRoute, planRoute } from "@/lib/plan";
import { rateLimited } from "@/lib/rate-limit";
import { MAX_KM, MIN_KM } from "@/lib/types";

export const maxDuration = 60;

const isPoint = (lng: unknown, lat: unknown) =>
  Number.isFinite(lng) && Math.abs(lng as number) <= 180 &&
  Number.isFinite(lat) && Math.abs(lat as number) <= 90;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (rateLimited(request, "route", 10)) return fail("Too many requests. Wait a minute and try again.", 429);

  const body = await request.json().catch(() => null);
  const { lng, lat, end, distanceKm, seed, direct } = body ?? {};

  // The plain way between two points: its length is what the distance field shows.
  if (direct === true) {
    if (!isPoint(lng, lat) || end == null || !isPoint(end.lng, end.lat)) {
      return fail("Choose a start and an end point.", 400);
    }
    try {
      return Response.json({ route: await directRoute(router, [lng, lat], [end.lng, end.lat]) });
    } catch (error) {
      if (error instanceof ServiceError) return fail(error.message, error.status);
      console.error(error);
      return fail("The route could not be generated. Try again.", 500);
    }
  }

  const valid =
    isPoint(lng, lat) && (end == null || isPoint(end.lng, end.lat)) &&
    Number.isFinite(distanceKm) && distanceKm >= MIN_KM && distanceKm <= MAX_KM &&
    Number.isInteger(seed) && seed >= 0 && seed < 1_000_000;
  if (!valid) return fail(`Choose a start point and a distance from ${MIN_KM} to ${MAX_KM} km.`, 400);

  try {
    const route = await planRoute(
      router, [lng, lat], end ? [end.lng, end.lat] : null, distanceKm * 1000, seed,
    );
    return Response.json({ route });
  } catch (error) {
    if (error instanceof ServiceError) return fail(error.message, error.status);
    console.error(error);
    return fail("The route could not be generated. Try again.", 500);
  }
}
