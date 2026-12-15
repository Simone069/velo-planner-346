import "server-only";

// Best effort, per server instance: protects the shared API quota from a single
// client. Use a shared store if you run several instances. x-forwarded-for is only
// trustworthy behind a proxy that overwrites it (Vercel does), so there is also
// a total ceiling per bucket that a forged header cannot get around.
const hits = new Map<string, number[]>();

function full(key: string, limit: number, now: number): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= limit) return true;
  recent.push(now);
  if (hits.size > 5000) for (const k of hits.keys()) if (!k.endsWith(":*")) hits.delete(k);
  hits.set(key, recent);
  return false;
}

export function rateLimited(request: Request, bucket: string, perMinute: number): boolean {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const now = Date.now();
  // "*" cannot be an address, so clearing per-client entries never touches it first.
  return full(`${bucket}:${ip}`, perMinute, now) || full(`${bucket}:*`, perMinute * 5, now);
}

// Failed attempts only (for the access code). Per client, plus a ceiling for everyone so that a
// forged address cannot be used to try again and again.
const failures = new Map<string, number[]>();
const WINDOW_MS = 15 * 60_000;
const GLOBAL_KEY = "*";

const clientOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";

function recent(key: string, now: number): number[] {
  const list = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  failures.set(key, list);
  return list;
}

export function lockedOut(request: Request, perClient: number, everyone: number): boolean {
  const now = Date.now();
  return recent(clientOf(request), now).length >= perClient || recent(GLOBAL_KEY, now).length >= everyone;
}

export function recordFailure(request: Request): void {
  const now = Date.now();
  if (failures.size > 5000) for (const k of failures.keys()) if (k !== GLOBAL_KEY) failures.delete(k);
  for (const key of [clientOf(request), GLOBAL_KEY]) recent(key, now).push(now);
}
