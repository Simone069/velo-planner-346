import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { accessToken, hasAccess, isPublicPath } from "@/lib/access";
import { toCsv, toGpx } from "@/lib/export";
import { detourWaypoints, distanceKm, loopWaypoints, simplify } from "@/lib/geo";
import { directRoute, planRoute, type Router } from "@/lib/plan";
import type { LngLat, Route } from "@/lib/types";

const BERN: LngLat = [7.447, 46.948];
const CHUR: LngLat = [9.53, 46.85];
const length = (p: LngLat[]) => p.reduce((s, x, i) => (i ? s + distanceKm(p[i - 1], x) : 0), 0);
const route = (distanceM: number): Route => ({
  coordinates: [[7, 46], [8, 47]], distanceM, durationS: 60, ascentM: null, surfaces: {},
});
// Pretends roads are 30 percent longer than straight lines.
const fake = (): Router => ({
  roundTrip: vi.fn(async (_s: LngLat, l: number) => route(l)),
  through: vi.fn(async (p: LngLat[]) => route(length(p) * 1300)),
});

describe("planRoute", () => {
  it("plans loops of any length from its own waypoints", async () => {
    for (const target of [40_000, 2_000_000]) {
      const router = fake();
      const result = await planRoute(router, BERN, null, target, 1);
      expect(router.roundTrip).not.toHaveBeenCalled();
      expect(Math.abs(result.distanceM - target)).toBeLessThan(target * 0.05);
    }
  });

  it("falls back to the service's own loop when no waypoint route works", async () => {
    const router = fake();
    router.through = vi.fn(async () => {
      throw new Error("unroutable");
    });
    expect((await planRoute(router, BERN, null, 40_000, 1)).distanceM).toBe(40_000);
  });

  it("detours to reach the distance on the way to an end point", async () => {
    const result = await planRoute(fake(), BERN, CHUR, 400_000, 2);
    expect(Math.abs(result.distanceM - 400_000)).toBeLessThan(20_000);
  });

  it("returns the direct way when the target is shorter than that", async () => {
    const router = fake();
    const result = await planRoute(router, BERN, CHUR, 20_000, 1);
    expect(router.through).toHaveBeenCalledTimes(1);
    expect(result.distanceM).toBeGreaterThan(150_000);
  });
});

describe("stops", () => {
  const A: LngLat = [8.0, 47.0];
  const B: LngLat = [8.6, 47.4];
  const C: LngLat = [9.2, 47.1];

  it("rides through every stop in order, without a detour when the target is short", async () => {
    const router = fake();
    await planRoute(router, BERN, CHUR, 10_000, 1, { stops: [A, B, C] });
    expect(router.through).toHaveBeenCalledTimes(1);
    expect(router.through).toHaveBeenCalledWith([BERN, A, B, C, CHUR]);
  });

  it("returns to the start after the last stop when there is no end point", async () => {
    const router = fake();
    await planRoute(router, BERN, null, 10_000, 1, { stops: [A, B] });
    expect(router.through).toHaveBeenCalledWith([BERN, A, B, BERN]);
  });

  it("adds a detour to the longest leg and keeps all stops", async () => {
    const router = fake();
    const result = await planRoute(router, BERN, CHUR, 400_000, 1, { stops: [A, B] });
    for (const [call] of (router.through as ReturnType<typeof vi.fn>).mock.calls.slice(1)) {
      const points = call as LngLat[];
      for (const stop of [A, B]) expect(points).toContainEqual(stop);
      expect(points[0]).toEqual(BERN);
      expect(points.at(-1)).toEqual(CHUR);
      // order of the stops is kept
      expect(points.indexOf(A)).toBeLessThan(points.indexOf(B));
    }
    expect(Math.abs(result.distanceM - 400_000)).toBeLessThan(400_000 * 0.08);
  });

  it("shows the plain way through the stops for the distance field", async () => {
    const router = fake();
    const result = await directRoute(router, BERN, null, [A, B]);
    expect(router.through).toHaveBeenCalledWith([BERN, A, B, BERN]);
    expect(result.distanceM).toBeGreaterThan(0);
  });
});

describe("directRoute", () => {
  it("is the plain way from start to end, without a detour", async () => {
    const router = fake();
    const result = await directRoute(router, BERN, CHUR);
    expect(router.through).toHaveBeenCalledTimes(1);
    expect(router.through).toHaveBeenCalledWith([BERN, CHUR]);
    expect(router.roundTrip).not.toHaveBeenCalled();
    expect(result.distanceM).toBeCloseTo(distanceKm(BERN, CHUR) * 1300, 0);
  });
});

describe("waypoints", () => {
  it("start and end where asked", () => {
    const loop = loopWaypoints(BERN, 500_000, 5);
    expect(loop[0]).toEqual(BERN);
    expect(loop.at(-1)).toEqual(BERN);
    const way = detourWaypoints(BERN, CHUR, 400_000, 1);
    expect([way[0], way.at(-1)]).toEqual([BERN, CHUR]);
  });

  it("rides a loop, not a spike, when the end is near the start", () => {
    const way = detourWaypoints(BERN, [7.44, 46.95], 200_000, 1);
    expect(way).toHaveLength(5);
    expect(distanceKm(way[1], way[3])).toBeGreaterThan(20);
  });

  it("simplifies long lines to the point budget, keeping the ends", () => {
    const line = Array.from({ length: 30_000 }, (_, i) => [7 + i / 10_000, 46 + Math.sin(i / 50) / 100]);
    const result = simplify(line, 2000);
    expect(result.length).toBeLessThanOrEqual(2000);
    expect([result[0], result.at(-1)]).toEqual([line[0], line.at(-1)]);
  });
});

describe("export", () => {
  it("writes a GPX track and a CSV line", () => {
    const line = [[7.4, 46.9, 540], [7.5, 47]];
    expect(toGpx("A <b>", line)).toContain('<trkpt lat="46.9" lon="7.4"><ele>540</ele></trkpt>');
    expect(toGpx("A <b>", line)).not.toContain("<b>");
    expect(toCsv("=1+1", line)).toBe(`WKT,name\n"LINESTRING (7.4 46.9, 7.5 47)","'=1+1"\n`);
  });
});

describe("access code", () => {
  it("accepts only the cookie for the current code and stays locked without one in production", async () => {
    vi.stubEnv("APP_ACCESS_CODE", "123456");
    expect(await hasAccess(await accessToken("123456"))).toBe(true);
    expect(await hasAccess(await accessToken("000000"))).toBe(false);
    expect(await hasAccess("123456")).toBe(false);
    vi.stubEnv("APP_ACCESS_CODE", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(await hasAccess(undefined)).toBe(false);
    vi.unstubAllEnvs();
  });

  it("leaves only shared links and the code form open", () => {
    expect(isPublicPath("/r/abc")).toBe(true);
    for (const path of ["/", "/api/route", "/api/geocode", "/routes", "/login"]) expect(isPublicPath(path)).toBe(false);
  });
});

describe("access code lockout", () => {
  it("locks a client out after three wrong codes and everyone after thirty", async () => {
    const { lockedOut, recordFailure } = await import("@/lib/rate-limit");
    const from = (ip: string) => new Request("http://x", { headers: { "x-forwarded-for": ip } });
    const a = from("1.1.1.1");
    for (let i = 0; i < 3; i++) {
      expect(lockedOut(a, 3, 30)).toBe(false);
      recordFailure(a);
    }
    expect(lockedOut(a, 3, 30)).toBe(true);
    expect(lockedOut(from("2.2.2.2"), 3, 30)).toBe(false);
    for (let i = 0; i < 30; i++) recordFailure(from(`9.9.9.${i}`));
    expect(lockedOut(from("2.2.2.2"), 3, 30)).toBe(true);
  });
});
