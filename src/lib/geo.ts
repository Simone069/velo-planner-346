import type { Coordinate, LngLat } from "./types";

const KM_PER_DEG = 111.32;
// Roads are longer than the straight lines between waypoints.
const ROAD_FACTOR = 1.3;

/** Flat-earth offset in km; accurate enough for placing waypoints. */
function move([lng, lat]: LngLat, east: number, north: number): LngLat {
  const nextLat = Math.max(-85, Math.min(85, lat + north / KM_PER_DEG));
  const nextLng = lng + east / (KM_PER_DEG * Math.cos((lat * Math.PI) / 180));
  return [((nextLng + 540) % 360) - 180, nextLat];
}

function offset(from: LngLat, to: LngLat): [number, number] {
  const lat = (((from[1] + to[1]) / 2) * Math.PI) / 180;
  const dLng = ((to[0] - from[0] + 540) % 360) - 180;
  return [dLng * KM_PER_DEG * Math.cos(lat), (to[1] - from[1]) * KM_PER_DEG];
}

export function distanceKm(a: LngLat, b: LngLat): number {
  return Math.hypot(...offset(a, b));
}

/** Waypoints on a circle through the start, in a direction chosen by the seed. */
export function loopWaypoints(start: LngLat, lengthM: number, seed: number): LngLat[] {
  const radius = lengthM / 1000 / ROAD_FACTOR / (2 * Math.PI);
  const bearing = ((seed * 137) % 360) * (Math.PI / 180);
  const center = move(start, radius * Math.sin(bearing), radius * Math.cos(bearing));
  const turn = seed % 2 ? 1 : -1;
  // Few waypoints make a round, calm loop; very long ones need more to keep their shape.
  const count = lengthM > 300_000 ? 5 : 3;
  const vias = Array.from({ length: count }, (_, i) => {
    const angle = bearing + Math.PI + turn * ((i + 1) / (count + 1)) * 2 * Math.PI;
    return move(center, radius * Math.sin(angle), radius * Math.cos(angle));
  });
  return [start, ...vias, start];
}

/** Waypoints along an arc from start to end that is long enough for the target. */
export function detourWaypoints(start: LngLat, end: LngLat, lengthM: number, seed: number): LngLat[] {
  const [east, north] = offset(start, end);
  const chord = Math.hypot(east, north);
  const wanted = lengthM / 1000 / ROAD_FACTOR;
  // With the end close to the start, an arc would be a thin out-and-back spike:
  // ride a round loop instead and finish at the end point.
  if (chord < wanted * 0.2) return [...loopWaypoints(start, lengthM, seed).slice(0, -1), end];
  const side = seed % 2 ? 1 : -1;
  const arc = (height: number) =>
    [0.25, 0.5, 0.75].map((t) => {
      const h = height * Math.sin(Math.PI * t) * side;
      return move(start, east * t - (north / chord) * h, north * t + (east / chord) * h);
    });
  const length = (points: LngLat[]) =>
    points.reduce((sum, p, i) => (i ? sum + distanceKm(points[i - 1], p) : 0), 0);

  let low = 0;
  let high = wanted;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (length([start, ...arc(mid), end]) < wanted) low = mid;
    else high = mid;
  }
  return [start, ...arc(low), end];
}

/** Douglas-Peucker, loosening the tolerance until the line fits the point budget. */
export function simplify(line: Coordinate[], maxPoints: number): Coordinate[] {
  let result = line;
  for (let tolerance = 0.00003; result.length > maxPoints; tolerance *= 2) {
    result = douglasPeucker(line, tolerance);
  }
  return result;
}

function douglasPeucker(line: Coordinate[], tolerance: number): Coordinate[] {
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    const [ax, ay] = line[first];
    const dx = line[last][0] - ax;
    const dy = line[last][1] - ay;
    const span = dx * dx + dy * dy;
    let worst = 0;
    let index = 0;
    for (let i = first + 1; i < last; i++) {
      const px = line[i][0] - ax;
      const py = line[i][1] - ay;
      const t = span ? Math.max(0, Math.min(1, (px * dx + py * dy) / span)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > worst) [worst, index] = [d, i];
    }
    if (worst > tolerance) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return line.filter((_, i) => keep[i]);
}
