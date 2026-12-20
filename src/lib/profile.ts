import { distanceKm } from "./geo";
import type { Coordinate, LngLat } from "./types";

/**
 * Everything the elevation chart, the stage list and the leg figures need, worked out from the route line
 * alone. Nothing here talks to the server: the line carries [lng, lat, elevation] per point.
 */

export interface Analysis {
  coords: Coordinate[];
  /** Metres from the start to each point. */
  dist: number[];
  totalM: number;
  /** Elevation per point in metres, or null when the line has none. */
  ele: number[] | null;
}

const lngLat = (c: Coordinate): LngLat => [c[0], c[1]];

export function analyse(coords: Coordinate[]): Analysis {
  const dist = new Array<number>(coords.length);
  let sum = 0;
  for (let i = 0; i < coords.length; i++) {
    if (i) sum += distanceKm(lngLat(coords[i - 1]), lngLat(coords[i])) * 1000;
    dist[i] = sum;
  }
  const ele = coords.length && coords.every((c) => Number.isFinite(c[2])) ? coords.map((c) => c[2]) : null;
  return { coords, dist, totalM: sum, ele };
}

/** Moving average over a window of `windowM` metres, centred on each point. */
export function smooth(values: number[], dist: number[], windowM: number): number[] {
  const half = windowM / 2;
  const out = new Array<number>(values.length);
  let lo = 0;
  let hi = 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    while (hi < values.length && dist[hi] <= dist[i] + half) sum += values[hi++];
    while (dist[lo] < dist[i] - half) sum -= values[lo++];
    out[i] = sum / (hi - lo);
  }
  return out;
}

/**
 * Metres climbed and descended between two points. A change only counts once it exceeds `threshold`,
 * so the jitter of elevation data does not add up to climbing that is not there.
 */
export function climbAndDrop(ele: number[], from: number, to: number, threshold = 3) {
  let up = 0;
  let down = 0;
  let ref = ele[from];
  for (let i = from + 1; i <= to; i++) {
    const delta = ele[i] - ref;
    if (delta >= threshold) {
      up += delta;
      ref = ele[i];
    } else if (delta <= -threshold) {
      down -= delta;
      ref = ele[i];
    }
  }
  return { up, down };
}

/**
 * Splits `total` over parts in the proportion of `raw`, in whole numbers that add up to exactly `total`.
 * The service's figure for the whole route stays the one that counts; the parts show where it happens.
 */
export function apportion(raw: number[], total: number): number[] {
  const sum = raw.reduce((a, b) => a + b, 0);
  if (!raw.length) return [];
  if (sum <= 0) return raw.map(() => 0);
  const exact = raw.map((v) => (v / sum) * total);
  const out = exact.map(Math.floor);
  let left = Math.round(total) - out.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0 && k < order.length; k++, left--) out[order[k][1]]++;
  return out;
}

/** Index of the point nearest to `metres` along the line, searching forward from `from`. */
function indexAt(dist: number[], metres: number, from = 0): number {
  let i = from;
  while (i < dist.length - 1 && dist[i + 1] <= metres) i++;
  return i < dist.length - 1 && metres - dist[i] > dist[i + 1] - metres ? i + 1 : i;
}

export interface Sample {
  /** Metres from the start. */
  d: number;
  /** Elevation in metres. */
  e: number;
  /** Index of the nearest point on the route line, to find the place on the map. */
  i: number;
}

export interface Chart {
  samples: Sample[];
  minE: number;
  maxE: number;
  totalM: number;
}

/** Evenly spaced, lightly smoothed samples for the elevation chart. Null when the route has no elevation. */
export function chartSamples(a: Analysis, count = 320): Chart | null {
  if (!a.ele || a.coords.length < 2 || a.totalM <= 0) return null;
  const smoothed = smooth(a.ele, a.dist, Math.max(60, a.totalM / count));
  const samples: Sample[] = [];
  let from = 0;
  for (let k = 0; k < count; k++) {
    const i = indexAt(a.dist, (a.totalM * k) / (count - 1), from);
    from = i;
    samples.push({ d: a.dist[i], e: smoothed[i], i });
  }
  let minE = Infinity;
  let maxE = -Infinity;
  for (const s of samples) {
    if (s.e < minE) minE = s.e;
    if (s.e > maxE) maxE = s.e;
  }
  return { samples, minE, maxE, totalM: a.totalM };
}

export interface Grades {
  /** Steepest climb over `GRADE_WINDOW_M`, in percent. */
  maxPct: number;
  /** The same for descents, as a positive number. */
  maxDownPct: number;
  lowM: number;
  highM: number;
}

export const GRADE_WINDOW_M = 250;

/** Steepest stretches, measured over a window long enough that elevation noise does not pass as a wall. */
export function gradeStats(a: Analysis): Grades | null {
  if (!a.ele || a.coords.length < 2 || a.totalM <= 0) return null;
  const e = smooth(a.ele, a.dist, 60);
  const window = Math.min(GRADE_WINDOW_M, a.totalM);
  let maxPct = 0;
  let maxDownPct = 0;
  let j = 0;
  for (let i = 0; i < e.length - 1; i++) {
    if (j < i) j = i;
    while (j < e.length - 1 && a.dist[j] - a.dist[i] < window) j++;
    const run = a.dist[j] - a.dist[i];
    if (run < window * 0.9) break; // the tail is shorter than the window
    const pct = ((e[j] - e[i]) / run) * 100;
    if (pct > maxPct) maxPct = pct;
    if (-pct > maxDownPct) maxDownPct = -pct;
  }
  let lowM = Infinity;
  let highM = -Infinity;
  for (const v of e) {
    if (v < lowM) lowM = v;
    if (v > highM) highM = v;
  }
  return { maxPct, maxDownPct, lowM, highM };
}

/** Total descent of the whole line, by the same rule as the climbing of its parts. */
export function descentOf(a: Analysis): number | null {
  return a.ele ? Math.round(climbAndDrop(a.ele, 0, a.ele.length - 1).down) : null;
}

export interface Part {
  fromIndex: number;
  toIndex: number;
  distM: number;
  /** Null when the route has no elevation. */
  ascentM: number | null;
  descentM: number | null;
  /** The route's time in proportion to this part's length: an estimate, not a separate calculation. */
  durationS: number;
}

interface Totals {
  durationS: number;
  ascentM: number | null;
}

function partsFrom(a: Analysis, indexes: number[], totals: Totals): Part[] {
  const spans = indexes.slice(1).map((to, k) => [indexes[k], to] as const);
  const rawUp = spans.map(([f, t]) => (a.ele ? climbAndDrop(a.ele, f, t).up : 0));
  const rawDown = spans.map(([f, t]) => (a.ele ? climbAndDrop(a.ele, f, t).down : 0));
  const wholeDown = a.ele ? climbAndDrop(a.ele, 0, a.ele.length - 1).down : 0;
  const up = a.ele && totals.ascentM !== null ? apportion(rawUp, totals.ascentM) : rawUp.map(Math.round);
  const down = a.ele ? apportion(rawDown, Math.round(wholeDown)) : [];
  return spans.map(([f, t], k) => ({
    fromIndex: f,
    toIndex: t,
    distM: a.dist[t] - a.dist[f],
    ascentM: a.ele ? up[k] : null,
    descentM: a.ele ? down[k] : null,
    durationS: a.totalM > 0 ? Math.round((totals.durationS * (a.dist[t] - a.dist[f])) / a.totalM) : 0,
  }));
}

/**
 * Days of riding: the route cut into the fewest equal parts that each stay within `limitM`.
 * A 250 km route with a 100 km limit gives three stages of about 83 km, not 100 + 100 + 50.
 */
export function stages(a: Analysis, limitM: number, totals: Totals): Part[] {
  if (a.coords.length < 2 || a.totalM <= 0 || limitM <= 0) return [];
  const count = Math.max(1, Math.ceil(a.totalM / limitM - 1e-9));
  const indexes = [0];
  for (let k = 1; k < count; k++) indexes.push(indexAt(a.dist, (a.totalM * k) / count, indexes[k - 1]));
  indexes.push(a.coords.length - 1);
  return partsFrom(a, indexes, totals);
}

const flat = (a: LngLat, b: LngLat) => {
  const x = (a[0] - b[0]) * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  const y = a[1] - b[1];
  return x * x + y * y;
};

/** For each place the route is meant to pass (start, stops, end), the nearest point of the line, in order. */
export function waypointIndexes(a: Analysis, places: LngLat[]): number[] {
  if (a.coords.length < 2 || places.length < 2) return [];
  const out = [0];
  for (let k = 1; k < places.length - 1; k++) {
    const from = out[k - 1];
    let best = Infinity;
    for (let i = from; i < a.coords.length; i++) best = Math.min(best, flat(lngLat(a.coords[i]), places[k]));
    // The first point that is about as close as the best, so a place the line passes twice is met the first time.
    const tolerance = (Math.sqrt(best) + 0.0004) ** 2;
    let pick = from;
    for (let i = from; i < a.coords.length; i++) {
      if (flat(lngLat(a.coords[i]), places[k]) <= tolerance) {
        pick = i;
        break;
      }
    }
    out.push(pick);
  }
  out.push(a.coords.length - 1);
  return out;
}

/** The stretch between each pair of neighbouring places: how far, how much climbing. */
export function legs(a: Analysis, places: LngLat[], totals: Totals): Part[] {
  const indexes = waypointIndexes(a, places);
  return indexes.length ? partsFrom(a, indexes, totals) : [];
}
