import { describe, expect, it, vi } from "vitest";
import { distanceNote, formatDuration } from "@/lib/format";
import { generateClosest } from "@/lib/generate";
import { parseRoute } from "@/lib/parse-ors";
import type { Route } from "@/lib/types";

const route = (distanceM: number): Route => ({
  coordinates: [[0, 0], [1, 1]], distanceM, durationS: 60, ascentM: null, surfaces: {},
});

describe("generateClosest", () => {
  it("stops as soon as a route is within 5 percent", async () => {
    const fetch = vi.fn(async () => route(51_000));
    await generateClosest(50_000, 1, fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shortens the request when the service overshoots", async () => {
    const fetch = vi.fn(async (length: number) => route(length * 1.3));
    const result = await generateClosest(50_000, 1, fetch);
    expect(Math.abs(result.distanceM - 50_000)).toBeLessThanOrEqual(2_500);
  });

  it("keeps the closest attempt and never asks for more than 100 km", async () => {
    const lengths = [70_000, 92_000, 60_000, 80_000];
    const fetch = vi.fn(async (_length: number) => route(lengths[fetch.mock.calls.length - 1]));
    expect((await generateClosest(100_000, 1, fetch, 100_000)).distanceM).toBe(92_000);
    expect(Math.max(...fetch.mock.calls.map(([l]) => l))).toBeLessThanOrEqual(100_000);
  });

  it("does not retry fatal errors", async () => {
    const fetch = vi.fn(async () => { throw Object.assign(new Error("quota"), { fatal: true }); });
    await expect(generateClosest(50_000, 1, fetch)).rejects.toThrow("quota");
    expect(fetch).toHaveBeenCalledTimes(1);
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
