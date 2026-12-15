import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessSecret, accessToken, sameText } from "@/lib/access";
import { checkLock, clearFailures, clientKey, recordFailure } from "@/lib/access-lock";
import { rateLimited } from "@/lib/rate-limit";

const back = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });

export async function POST(request: NextRequest) {
  const expected = process.env.APP_ACCESS_CODE;
  const secret = accessSecret();
  if (!expected || !secret) return back("/access?error=setup");

  // A cheap first guard against floods. The real limit is the lockout below.
  if (rateLimited(request, "access", 5)) return back("/access?error=wait");

  const client = await clientKey(request, secret);
  const lock = await checkLock(client);
  if (lock.locked) return back(`/access?error=locked&minutes=${lock.minutes}`);

  const form = await request.formData().catch(() => null);
  if (!sameText(String(form?.get("code") ?? "").trim(), expected)) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    const after = await recordFailure(client);
    return back(
      after.locked ? `/access?error=locked&minutes=${after.minutes}` : `/access?error=wrong&left=${after.left}`,
    );
  }

  await clearFailures(client);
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
