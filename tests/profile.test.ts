import { describe, expect, it } from "vitest";
import {
  analyse, apportion, chartSamples, climbAndDrop, descentOf, gradeStats, legs, smooth, stages, waypointIndexes,
} from "@/lib/profile";
import type { Coordinate } from "@/lib/types";

// A line due north from 46.0°N, one point every ~111 m (0.001°), climbing 6 m per point: a 5.4 % ramp.
function ramp(points: number, perPoint = 6): Coordinate[] {
  return Array.from({ length: points }, (_, i) => [8, 46 + i * 0.001, 500 + i * perPoint]);
}

describe("analyse", () => {
  it("measures the line in metres", () => {
    const a = analyse(ramp(91)); // 90 steps of 0.001° of latitude, about 111.2 m each
    expect(a.totalM).toBeGreaterThan(9_900);
    expect(a.totalM).toBeLessThan(10_100);
    expect(a.dist[0]).toBe(0);
  });

  it("has no elevation when a point lacks it", () => {
    expect(analyse([[8, 46], [8, 46.01]]).ele).toBeNull();
    expect(analyse([[8, 46, 500], [8, 46.01]]).ele).toBeNull();
  });
});

describe("climbAndDrop", () => {
  it("ignores jitter below the threshold", () => {
    const wobble = [500, 501, 500, 502, 500, 501, 500];
    expect(climbAndDrop(wobble, 0, wobble.length - 1)).toEqual({ up: 0, down: 0 });
  });

  it("counts real climbs and descents", () => {
    expect(climbAndDrop([500, 520, 560, 540, 500], 0, 4)).toEqual({ up: 60, down: 60 });
  });
});

describe("apportion", () => {
  it("adds up to the total exactly", () => {
    for (const total of [1, 7, 100, 812]) {
      const parts = apportion([13.2, 40.7, 9.1, 30], total);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("gives nothing to a part without climbing", () => {
    expect(apportion([0, 10, 0], 100)).toEqual([0, 100, 0]);
    expect(apportion([0, 0], 50)).toEqual([0, 0]);
  });
});

describe("smooth", () => {
  it("flattens a spike but keeps a ramp's line", () => {
    const dist = [0, 100, 200, 300, 400];
    expect(smooth([0, 0, 90, 0, 0], dist, 200)[2]).toBeCloseTo(30);
    expect(smooth([0, 10, 20, 30, 40], dist, 200)[2]).toBeCloseTo(20);
  });
});

describe("chartSamples", () => {
  it("returns evenly spaced samples from the first to the last point", () => {
    const chart = chartSamples(analyse(ramp(91)), 50)!;
    expect(chart.samples).toHaveLength(50);
    expect(chart.samples[0].i).toBe(0);
    expect(chart.samples[49].i).toBe(90);
    expect(chart.minE).toBeLessThan(chart.maxE);
    expect(chart.samples.every((s, k) => !k || s.d >= chart.samples[k - 1].d)).toBe(true);
  });

  it("is null without elevation", () => {
    expect(chartSamples(analyse([[8, 46], [8, 46.01]]))).toBeNull();
  });
});

describe("gradeStats", () => {
  it("finds the grade of a steady ramp", () => {
    const grades = gradeStats(analyse(ramp(91)))!;
    expect(grades.maxPct).toBeGreaterThan(5);
    expect(grades.maxPct).toBeLessThan(5.8);
    expect(grades.maxDownPct).toBe(0);
    expect(grades.lowM).toBeLessThan(grades.highM);
  });

  it("reports a descent as a positive number", () => {
    expect(gradeStats(analyse(ramp(91, -6)))!.maxDownPct).toBeGreaterThan(5);
  });
});

describe("stages", () => {
  const a = analyse(ramp(91)); // about 10 km
  const totals = { durationS: 3600, ascentM: 540 };

  it("cuts into the fewest equal parts within the limit", () => {
    const parts = stages(a, 4_000, totals);
    expect(parts).toHaveLength(3);
    for (const p of parts) expect(p.distM).toBeLessThan(4_000);
    expect(Math.abs(parts[0].distM - parts[2].distM)).toBeLessThan(300);
  });

  it("is one stage when the route is within the limit", () => {
    expect(stages(a, 20_000, totals)).toHaveLength(1);
  });

  it("covers the whole line and keeps the service's totals", () => {
    const parts = stages(a, 3_000, totals);
    expect(parts[0].fromIndex).toBe(0);
    expect(parts.at(-1)!.toIndex).toBe(90);
    parts.slice(1).forEach((p, k) => expect(p.fromIndex).toBe(parts[k].toIndex));
    expect(parts.reduce((s, p) => s + p.ascentM!, 0)).toBe(540);
    expect(Math.abs(parts.reduce((s, p) => s + p.durationS, 0) - 3600)).toBeLessThanOrEqual(parts.length);
  });
});

describe("legs", () => {
  const a = analyse(ramp(91));
  const totals = { durationS: 3600, ascentM: 540 };

  it("finds the stops along the line, in order", () => {
    const places: [number, number][] = [[8, 46], [8.00005, 46.03], [8, 46.06], [8, 46.09]];
    expect(waypointIndexes(a, places)).toEqual([0, 30, 60, 90]);
    const parts = legs(a, places, totals);
    expect(parts).toHaveLength(3);
    expect(parts.reduce((s, p) => s + p.distM, 0)).toBeCloseTo(a.totalM, 0);
  });

  it("never goes back along the line", () => {
    // The second stop is closest to an early point, but must be met after the first.
    const places: [number, number][] = [[8, 46], [8, 46.05], [8, 46.01], [8, 46.09]];
    const idx = waypointIndexes(a, places);
    expect(idx[2]).toBeGreaterThanOrEqual(idx[1]);
  });

  it("has no ascent without elevation", () => {
    const bare = analyse(ramp(11).map(([lng, lat]) => [lng, lat]));
    const parts = legs(bare, [[8, 46], [8, 46.01]], { durationS: 600, ascentM: null });
    expect(parts[0].ascentM).toBeNull();
    expect(descentOf(bare)).toBeNull();
  });
});
