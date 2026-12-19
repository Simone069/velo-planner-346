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
