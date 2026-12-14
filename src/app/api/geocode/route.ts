import { reverseGeocode, searchPlaces, ServiceError } from "@/lib/ors";
import { rateLimited } from "@/lib/rate-limit";
import type { LngLat } from "@/lib/types";

function point(params: URLSearchParams): LngLat | undefined {
  const lng = Number(params.get("lng") ?? NaN);
  const lat = Number(params.get("lat") ?? NaN);
  return Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? [lng, lat] : undefined;
}

export async function GET(request: Request) {
  if (rateLimited(request, "geocode", 60)) {
    return Response.json({ error: "Too many searches. Wait a moment." }, { status: 429 });
  }
  const params = new URL(request.url).searchParams;
  const q = params.get("q")?.trim().slice(0, 120);
  const at = point(params);
  try {
    if (q && q.length >= 3) return Response.json({ places: await searchPlaces(q, at) });
    if (!q && at) return Response.json({ places: await reverseGeocode(at) });
    return Response.json({ places: [] });
  } catch (error) {
    const known = error instanceof ServiceError;
    if (!known) console.error(error);
    return Response.json(
      { error: known ? error.message : "Address search failed. Pick the start on the map instead." },
      { status: known ? error.status : 500 },
    );
  }
}
