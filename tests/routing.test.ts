import { describe, expect, it, vi } from "vitest";
import { distanceNote, formatDuration } from "@/lib/format";
import { messiness, removeDetours } from "@/lib/clean";
import { generateBest } from "@/lib/generate";
import { parseRoute } from "@/lib/parse-ors";
import type { Route } from "@/lib/types";

const route = (distanceM: number): Route => ({
  coordinates: [[0, 0], [1, 1]], distanceM, durationS: 60, ascentM: null, surfaces: {},
});

describe("generateBest", () => {
  it("tries three directions and stops when one already fits", async () => {
    const fetch = vi.fn(async () => route(51_000));
    await generateBest(50_000, 1, fetch);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("corrects the requested length when the service overshoots", async () => {
    const fetch = vi.fn(async (length: number) => route(length * 1.3));
    const result = await generateBest(50_000, 1, fetch);
    expect(Math.abs(result.distanceM - 50_000)).toBeLessThanOrEqual(2_500);
  });

  it("reports the error when every direction fails", async () => {
    await expect(generateBest(50_000, 1, async () => { throw new Error("quota"); })).rejects.toThrow("quota");
  });
});

describe("generateBest with a climbing wish", () => {
  // Every direction climbs differently: seed 1 is flat, 3 is hilly, 5 is mountainous.
  const climbing = (m: number): Route => ({ ...route(50_000), ascentM: m });
  const bySeed = vi.fn(async (_length: number, seed: number) => climbing(seed === 1 ? 100 : seed === 3 ? 800 : 2000));

  it("tries more directions and picks the one whose climb fits", async () => {
    bySeed.mockClear();
    const hilly = await generateBest(50_000, 1, bySeed, { ascentM: 800 });
    expect(bySeed).toHaveBeenCalledTimes(5);
    expect(hilly.ascentM).toBe(800);
    const flat = await generateBest(50_000, 1, bySeed, { ascentM: 100 });
    expect(flat.ascentM).toBe(100);
    const mountain = await generateBest(50_000, 1, bySeed, { ascentM: 2000 });
    expect(mountain.ascentM).toBe(2000);
  });

  it("does not let the climb win over the length", async () => {
    const fetch = vi.fn(async (_l: number, seed: number) =>
      seed === 2 ? { ...route(80_000), ascentM: 800 } : { ...route(50_000), ascentM: 100 });
    const result = await generateBest(50_000, 1, fetch, { ascentM: 800 });
    expect(result.distanceM).toBe(50_000);
  });

  it("ignores the climb when the service gives none", async () => {
    const fetch = vi.fn(async () => route(50_000));
    await generateBest(50_000, 1, fetch, { ascentM: 800 });
    expect(fetch).toHaveBeenCalledTimes(5);
  });
});

describe("removeDetours", () => {
  const line = (points: number[][]): Route => ({ ...route(10_000), coordinates: points });

  it("cuts a dead-end spur and a small loop but keeps the round trip", () => {
    const square = [[7, 46], [7.1, 46], [7.1, 46.1], [7, 46.1], [7, 46]];
    const messy = [
      [7, 46], [7.05, 46], [7.05, 45.99], [7.05, 46], // spur
      [7.1, 46], [7.1, 46.05], [7.11, 46.05], [7.11, 46.06], [7.1, 46.05], // small loop
      [7.1, 46.1], [7, 46.1], [7, 46],
    ];
    const result = removeDetours(line(messy));
    expect(result.coordinates).toEqual([square[0], [7.05, 46], square[1], [7.1, 46.05], ...square.slice(2)]);
    expect(result.distanceM).toBeLessThan(10_000);
    expect(messiness(result.coordinates)).toBeLessThan(messiness(messy));
  });

  it("recounts the way types of what is left", () => {
    const result = removeDetours({
      ...line([[7, 46], [7.1, 46], [7.1, 45.99], [7.1, 46], [7.2, 46]]),
      ways: [[0, 1, "cycleway"], [1, 3, "path"], [3, 4, "road"]],
    });
    expect(Object.keys(result.surfaces).sort()).toEqual(["cycleway", "road"]);
  });
});

describe("parseRoute", () => {
  it("reads distance, time, climb and way types from a GeoJSON response", () => {
    const parsed = parseRoute({
      features: [{
        geometry: { coordinates: [[7.4, 46.9, 540], [7.5, 46.9, 560]] },
        properties: {
          summary: { distance: 1000.4, duration: 200.2 }, ascent: 20.6,
          extras: { waytypes: { summary: [{ value: 6, distance: 600 }, { value: 4, distance: 100 }, { value: 7, distance: 100 }, { value: 9, distance: 200 }] } },
        },
      }],
    });
    expect(parsed).toMatchObject({ distanceM: 1000, durationS: 200, ascentM: 21, surfaces: { cycleway: 600, path: 200, other: 200 } });
  });

  it("rejects an empty response", () => {
    expect(() => parseRoute({ features: [] })).toThrow();
  });
});

describe("formatting", () => {
  it("formats time and distance differences", () => {
    expect(formatDuration(5400)).toBe("1 h 30 min");
    expect(distanceNote(52_100, 50_000)).toBe("2.1 km longer than the 50 km you asked for");
  });
});
