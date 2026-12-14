// The shared access code lives only in APP_ACCESS_CODE: this repository is public.
export const ACCESS_COOKIE = "veloroute.access";

/** Cookie value proving the visitor knew the current code. */
export async function accessToken(code: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`veloroute:${code}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Without a configured code, production stays locked; local development is open. */
export async function hasAccess(cookie: string | undefined): Promise<boolean> {
  const code = process.env.APP_ACCESS_CODE;
  if (!code) return process.env.NODE_ENV !== "production";
  return cookie === (await accessToken(code));
}

// Reachable without the code: the code form itself, shared route links, email confirmation.
export function isPublicPath(path: string): boolean {
  return path === "/access" || path === "/api/access" || path === "/auth/confirm" || path.startsWith("/r/");
}
