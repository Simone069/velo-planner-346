import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accessToken, hasAccess, sameText, sign } from "@/lib/access";

// The lockout module is meant for the server only; the test stands in for it.
vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("access cookie", () => {
  beforeEach(() => {
    vi.stubEnv("APP_ACCESS_CODE", "123456");
    vi.stubEnv("APP_ACCESS_SECRET", "a-long-random-server-secret");
  });

  it("cannot be computed from the code alone", async () => {
    // The old cookie was a plain hash of the code. Anyone could test guesses against every page with it.
    const old = createHash("sha256").update("veloroute:123456").digest("hex");
    expect(await hasAccess(old)).toBe(false);
    expect(await hasAccess(await accessToken("123456"))).toBe(true);
  });

  it("depends on the secret, so a changed secret signs everyone out", async () => {
    const cookie = await accessToken("123456");
    vi.stubEnv("APP_ACCESS_SECRET", "another-secret");
    expect(await hasAccess(cookie)).toBe(false);
  });

  it("stays locked in production without a secret, even for a matching cookie", async () => {
    const cookie = await accessToken("123456");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ACCESS_SECRET", "");
    vi.stubEnv("ORS_API_KEY", "");
    expect(await hasAccess(cookie)).toBe(false);
  });

  it("falls back to the server-only routing key as the secret", async () => {
    vi.stubEnv("APP_ACCESS_SECRET", "");
    vi.stubEnv("ORS_API_KEY", "routing-key");
    expect(await hasAccess(await accessToken("123456"))).toBe(true);
    expect(await sign("x")).toBe(await sign("x", "routing-key"));
  });

  it("compares text without stopping at the first difference", () => {
    expect(sameText("abc", "abc")).toBe(true);
    expect(sameText("abc", "abd")).toBe(false);
    expect(sameText("abc", "abcd")).toBe(false);
    expect(sameText("", "")).toBe(true);
  });
});

describe("lockout after wrong codes", () => {
  const visitor = (ip: string) => new Request("http://localhost/api/access", { headers: { "x-forwarded-for": ip } });

  async function load() {
    vi.resetModules();
    return await import("@/lib/access-lock");
  }

  it("allows 3 wrong codes, then locks the visitor out", async () => {
    const lock = await load();
    const keys = await lock.visitorKeys(visitor("203.0.113.7"), "secret");
    expect(await lock.checkLock(keys)).toMatchObject({ locked: false, left: 3 });
    expect(await lock.recordFailure(keys)).toMatchObject({ locked: false, left: 2 });
    expect(await lock.recordFailure(keys)).toMatchObject({ locked: false, left: 1 });
    const third = await lock.recordFailure(keys);
    expect(third).toMatchObject({ locked: true, left: 0 });
    expect(third.minutes).toBe(lock.LOCK_MINUTES);
    expect(await lock.checkLock(keys)).toMatchObject({ locked: true });
  });

  it("does not lock out other visitors", async () => {
    const lock = await load();
    const bad = await lock.visitorKeys(visitor("203.0.113.7"), "secret");
    const other = await lock.visitorKeys(visitor("198.51.100.4"), "secret");
    for (let i = 0; i < 3; i++) await lock.recordFailure(bad);
    expect(await lock.checkLock(bad)).toMatchObject({ locked: true });
    expect(await lock.checkLock(other)).toMatchObject({ locked: false, left: 3 });
  });

  it("locks everyone out when too many wrong codes come from many addresses", async () => {
    const lock = await load();
    for (let i = 0; i < lock.MAX_FAILURES_EVERYONE; i++) {
      await lock.recordFailure(await lock.visitorKeys(visitor(`10.0.0.${i}`), "secret"));
    }
    const fresh = await lock.visitorKeys(visitor("192.0.2.99"), "secret");
    expect(await lock.checkLock(fresh)).toMatchObject({ locked: true });
  });

  it("ends the lockout after the lock time and starts counting again", async () => {
    vi.useFakeTimers();
    const lock = await load();
    const keys = await lock.visitorKeys(visitor("203.0.113.7"), "secret");
    for (let i = 0; i < 3; i++) await lock.recordFailure(keys);
    vi.advanceTimersByTime((lock.LOCK_MINUTES - 1) * 60_000);
    expect(await lock.checkLock(keys)).toMatchObject({ locked: true, minutes: 1 });
    vi.advanceTimersByTime(2 * 60_000);
    expect(await lock.checkLock(keys)).toMatchObject({ locked: false });
    expect(await lock.recordFailure(keys)).toMatchObject({ locked: false, left: 2 });
  });

  it("forgets the wrong codes of a visitor after a right one", async () => {
    const lock = await load();
    const keys = await lock.visitorKeys(visitor("203.0.113.7"), "secret");
    await lock.recordFailure(keys);
    await lock.recordFailure(keys);
    await lock.clearFailures(keys);
    expect(await lock.recordFailure(keys)).toMatchObject({ locked: false, left: 2 });
  });

  it("keys do not reveal the address and depend on the secret", async () => {
    const lock = await load();
    const keys = await lock.visitorKeys(visitor("203.0.113.7"), "secret");
    expect(keys.client).toMatch(/^[0-9a-f]{64}$/);
    expect(keys.client).not.toContain("203");
    expect(keys.client).not.toBe((await lock.visitorKeys(visitor("203.0.113.7"), "other secret")).client);
    expect(keys.everyone).not.toBe(keys.client);
  });
});
