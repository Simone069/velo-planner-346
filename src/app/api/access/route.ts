import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessToken } from "@/lib/access";
import { lockedOut, recordFailure } from "@/lib/rate-limit";

const MAX_WRONG = 3;
// Across all visitors, so that rotating addresses does not give unlimited tries.
const MAX_WRONG_EVERYONE = 30;

const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });

export async function POST(request: NextRequest) {
  // Six digits can be guessed by a script: three wrong codes lock a visitor out for 15 minutes.
  if (lockedOut(request, MAX_WRONG, MAX_WRONG_EVERYONE)) return back("/access?error=wait");

  const form = await request.formData().catch(() => null);
  const expected = process.env.APP_ACCESS_CODE;
  if (!expected) return back("/access?error=setup");
  if (String(form?.get("code") ?? "").trim() !== expected) {
    recordFailure(request);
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
