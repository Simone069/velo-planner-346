import { generateClosest } from "@/lib/generate";
import { fetchRoundTrip, ServiceError } from "@/lib/ors";
import { rateLimited } from "@/lib/rate-limit";
import { MAX_KM, MIN_KM } from "@/lib/types";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (rateLimited(request, "route", 10)) return fail("Too many requests. Wait a minute and try again.", 429);

  const body = await request.json().catch(() => null);
  const { lng, lat, distanceKm, seed } = body ?? {};
  const valid =
    Number.isFinite(lng) && Math.abs(lng) <= 180 &&
    Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    Number.isFinite(distanceKm) && distanceKm >= MIN_KM && distanceKm <= MAX_KM &&
    Number.isInteger(seed) && seed >= 0 && seed < 1_000_000;
  if (!valid) return fail(`Choose a start point and a distance from ${MIN_KM} to ${MAX_KM} km.`, 400);

  try {
    const route = await generateClosest(distanceKm * 1000, seed, (length, s) =>
      fetchRoundTrip([lng, lat], length, s),
    );
    return Response.json({ route });
  } catch (error) {
    if (error instanceof ServiceError) return fail(error.message, error.status);
    console.error(error);
    return fail("The route could not be generated. Try again.", 500);
  }
}
