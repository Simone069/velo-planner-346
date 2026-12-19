// The shared access code lives only in APP_ACCESS_CODE: this repository is public.
export const ACCESS_COOKIE = "veloroute.access";

/**
 * The secret that signs the access cookie and the keys of the lockout. It must be something a visitor
 * cannot know. Without it, the cookie could be computed from a guessed code, and every page would
 * answer "right or wrong" to a guess, which gets around any limit on the code form.
 * Production needs APP_ACCESS_SECRET (or, as a fallback, the server-only ORS_API_KEY).
 */
export function accessSecret(): string {
  const secret = process.env.APP_ACCESS_SECRET || process.env.ORS_API_KEY || "";
  return secret || (process.env.NODE_ENV === "production" ? "" : "development-only-secret");
}

/** HMAC-SHA-256 of a message, as hex. */
export async function sign(message: string, secret = accessSecret()): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const bytes = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Cookie value proving the visitor knew the current code. Only the server can compute it. */
export const accessToken = (code: string) => sign(`veloroute:access:${code}`);

/** Equal strings, in time that does not depend on where they differ. */
export function sameText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Without a configured code or secret, production stays locked; local development is open. */
export async function hasAccess(cookie: string | undefined): Promise<boolean> {
  const code = process.env.APP_ACCESS_CODE;
  if (!code) return process.env.NODE_ENV !== "production";
  if (!accessSecret() || !cookie) return false;
  return sameText(cookie, await accessToken(code));
}

// Reachable without the code: the code form itself, shared route links, email confirmation.
export function isPublicPath(path: string): boolean {
  return path === "/access" || path === "/api/access" || path === "/auth/confirm" || path.startsWith("/r/");
}
