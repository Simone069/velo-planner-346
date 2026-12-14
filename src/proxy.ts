import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, hasAccess, isPublicPath } from "@/lib/access";
import { supabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

// Checks the access code, then refreshes the Supabase session cookie.
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!isPublicPath(path) && !(await hasAccess(request.cookies.get(ACCESS_COOKIE)?.value))) {
    return path.startsWith("/api/")
      ? NextResponse.json({ error: "Enter the access code first. Reload the page." }, { status: 401 })
      : NextResponse.redirect(new URL("/access", request.url));
  }

  let response = NextResponse.next({ request });
  if (!supabaseConfigured) return response;

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        // Keeps CDNs from caching a response that carries a session cookie.
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|maplibre/|favicon.ico|icon.svg).*)"],
};
