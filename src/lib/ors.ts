import "server-only";
import { parseRoute } from "./parse-ors";
import type { LngLat, Route, Start } from "./types";

const BASE = process.env.ORS_BASE_URL ?? "https://api.heigit.org/openrouteservice";
const GEOCODE = process.env.ORS_GEOCODE_URL ?? "https://api.heigit.org/pelias/v1";

export class ServiceError extends Error {
  constructor(message: string, readonly status: number, readonly fatal = false) {
    super(message);
  }
}

function apiKey(): string {
  const key = process.env.ORS_API_KEY;
  if (!key) {
    throw new ServiceError("Routing is not set up: ORS_API_KEY is missing on the server.", 503, true);
  }
  return key;
}

async function call(url: string, init: RequestInit = {}): Promise<any> {
  const headers = { Authorization: apiKey(), "Content-Type": "application/json", ...init.headers };
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ServiceError("The routing service did not respond. Try again in a moment.", 504);
  }
  if (res.ok) return res.json();

  console.error("openrouteservice", res.status, (await res.text()).slice(0, 500));
  if (res.status === 429) {
    throw new ServiceError("The routing quota is used up for now. Try again later.", 429, true);
  }
  if (res.status === 401 || res.status === 403) {
    throw new ServiceError("The routing service rejected the server's API key, or its quota is used up.", 503, true);
  }
  if (res.status === 404) {
    throw new ServiceError("No rideable loop found from this point. Move the start closer to a road.", 422);
  }
  throw new ServiceError("The routing service could not build a route. Try another start point.", 502);
}

export async function fetchRoundTrip(start: LngLat, lengthM: number, seed: number): Promise<Route> {
  const data = await call(`${BASE}/v2/directions/cycling-regular/geojson`, {
    method: "POST",
    body: JSON.stringify({
      coordinates: [start],
      options: {
        round_trip: { length: lengthM, points: 4, seed },
        avoid_features: ["ferries", "steps", "fords"],
      },
      elevation: true,
      extra_info: ["waytype"],
      instructions: false,
    }),
  });
  return parseRoute(data);
}

function toStarts(data: any): Start[] {
  return (data.features ?? []).map((f: any) => ({
    lng: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
    label: String(f.properties.label ?? f.properties.name ?? "Unnamed place").slice(0, 200),
  }));
}

export async function searchPlaces(text: string, focus?: LngLat): Promise<Start[]> {
  const params = new URLSearchParams({ text, size: "5" });
  if (focus) {
    params.set("focus.point.lon", String(focus[0]));
    params.set("focus.point.lat", String(focus[1]));
  }
  return toStarts(await call(`${GEOCODE}/autocomplete?${params}`));
}

export async function reverseGeocode([lng, lat]: LngLat): Promise<Start[]> {
  const params = new URLSearchParams({ "point.lon": String(lng), "point.lat": String(lat), size: "1" });
  return toStarts(await call(`${GEOCODE}/reverse?${params}`));
}
