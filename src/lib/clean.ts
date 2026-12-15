import { distanceKm } from "./geo";
import type { Coordinate, LngLat, Route, SurfaceKey, Surfaces } from "./types";

// A stretch that comes back to where it left the route is a detour if it is shorter than this share.
const MAX_DETOUR_SHARE = 0.3;

const key = (p: Coordinate) => `${p[0]},${p[1]}`;
const metres = (a: Coordinate, b: Coordinate) => distanceKm(a as LngLat, b as LngLat) * 1000;
const climb = (line: Coordinate[]) =>
  line.reduce((sum, p, i) => (i ? sum + Math.max(0, (p[2] ?? 0) - (line[i - 1][2] ?? 0)) : 0), 0);

/**
 * Cuts out dead-end spurs and small loops. Both show up as the route visiting
 * the same map node twice, so riding straight on from that node stays on real ways.
 */
export function removeDetours(route: Route): Route {
  const line = route.coordinates;
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + metres(line[i - 1], line[i]));
  const total = along[line.length - 1];

  // Kept points, each with the index of the original segment that leads to it.
  const kept: { point: number; segment: number }[] = [];
  const seen = new Map<string, number>();
  for (let i = 0; i < line.length; i++) {
    const at = seen.get(key(line[i]));
    if (at !== undefined && along[i] - along[kept[at].point] < total * MAX_DETOUR_SHARE) {
      while (kept.length > at + 1) {
        const dropped = key(line[kept.pop()!.point]);
        if (seen.get(dropped) === kept.length) seen.delete(dropped);
      }
      // Continue from here, measuring later detours from the latest visit.
      kept[at].point = i;
      continue;
    }
    seen.set(key(line[i]), kept.length);
    kept.push({ point: i, segment: i - 1 });
  }
  if (kept.length === line.length || kept.length < 2) return route;

  const coordinates = kept.map((k) => line[k.point]);
  const typeOf: SurfaceKey[] = [];
  for (const [from, to, type] of route.ways ?? []) for (let i = from; i < to; i++) typeOf[i] = type;
  let length = 0;
  const byType: Surfaces = {};
  for (const { segment } of kept.slice(1)) {
    const m = along[segment + 1] - along[segment];
    length += m;
    const type = typeOf[segment];
    if (type) byType[type] = (byType[type] ?? 0) + m;
  }
  const ratio = total ? length / total : 1;
  const scale = total ? route.distanceM / total : 1;
  const surfaces = Object.fromEntries(
    Object.entries(route.ways?.length ? byType : route.surfaces).map(([k, v]) => [
      k, Math.round(v * (route.ways?.length ? scale : ratio)),
    ]),
  );
  const before = climb(line);
  return {
    coordinates,
    distanceM: Math.round(route.distanceM * ratio),
    durationS: Math.round(route.durationS * ratio),
    ascentM: route.ascentM === null || !before ? route.ascentM : Math.round((route.ascentM * climb(coordinates)) / before),
    surfaces,
  };
}

/** Lower is tidier: little road ridden twice and few sharp turns. */
export function messiness(line: Coordinate[]): number {
  let total = 0;
  let twice = 0;
  const ridden = new Set<string>();
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [key(line[i - 1]), key(line[i])];
    const segment = a < b ? `${a};${b}` : `${b};${a}`;
    const m = metres(line[i - 1], line[i]);
    total += m;
    if (ridden.has(segment)) twice += m;
    ridden.add(segment);
  }

  // Compare headings over steps of at least 40 m, so that curves do not count as turns.
  let turns = 0;
  let from = line[0];
  let heading: number | null = null;
  for (const p of line) {
    if (metres(from, p) < 40) continue;
    const next: number = Math.atan2(p[1] - from[1], (p[0] - from[0]) * Math.cos((p[1] * Math.PI) / 180));
    if (heading !== null && Math.abs(Math.atan2(Math.sin(next - heading), Math.cos(next - heading))) > Math.PI / 3) turns++;
    [from, heading] = [p, next];
  }
  return total ? (twice / total) * 4 + (turns / (total / 1000)) * 0.15 : 0;
}
