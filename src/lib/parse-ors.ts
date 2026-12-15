import type { Route, SurfaceKey, Surfaces } from "./types";

// openrouteservice "waytype" ids.
const WAY_TYPES: Record<number, SurfaceKey> = {
  1: "mainRoad", // state road
  2: "road",
  3: "street",
  4: "path",
  5: "path", // track
  6: "cycleway",
  7: "path", // footway
};

export function parseRoute(data: any): Route {
  const feature = data?.features?.[0];
  const coordinates = feature?.geometry?.coordinates;
  const summary = feature?.properties?.summary;
  if (!Array.isArray(coordinates) || coordinates.length < 2 || !summary?.distance) {
    throw new Error("The routing service returned an empty route.");
  }
  const surfaces: Surfaces = {};
  for (const item of feature.properties.extras?.waytypes?.summary ?? []) {
    const key = WAY_TYPES[item.value] ?? "other";
    surfaces[key] = Math.round((surfaces[key] ?? 0) + item.distance);
  }
  const ways: Route["ways"] = (feature.properties.extras?.waytypes?.values ?? []).map(
    ([from, to, id]: number[]) => [from, to, WAY_TYPES[id] ?? "other"],
  );
  const ascent = feature.properties.ascent;
  return {
    ways,
    coordinates,
    distanceM: Math.round(summary.distance),
    durationS: Math.round(summary.duration),
    ascentM: typeof ascent === "number" ? Math.round(ascent) : null,
    surfaces,
  };
}
