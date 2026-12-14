import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessToken } from "@/lib/access";
import { rateLimited } from "@/lib/rate-limit";

const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });

export async function POST(request: NextRequest) {
  // Six digits can be guessed by a script, so attempts are strictly limited.
  if (rateLimited(request, "access", 5)) return back("/access?error=wait");

  const form = await request.formData().catch(() => null);
  const expected = process.env.APP_ACCESS_CODE;
  if (!expected) return back("/access?error=setup");
  if (String(form?.get("code") ?? "").trim() !== expected) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    return back("/access?error=wrong");
  }

  const response = back("/");
  response.cookies.set(ACCESS_COOKIE, await accessToken(expected), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return response;
}
