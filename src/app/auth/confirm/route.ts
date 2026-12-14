import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const EMAIL_TYPES: EmailOtpType[] = ["email", "signup", "magiclink"];

// Landing point of the email confirmation link. The link is built from the email template
// (`/auth/confirm?token_hash=...&type=email`), so it goes straight to this site. The older
// `?code=` form, which comes back from Supabase's own address, still works.
export async function GET(request: NextRequest) {
  const failed = () => NextResponse.redirect(new URL("/login?error=link", request.url));
  if (!supabaseConfigured) return failed();

  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code");

  const supabase = await createClient();
  let confirmed = false;
  if (tokenHash && type && EMAIL_TYPES.includes(type)) {
    confirmed = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  } else if (code) {
    confirmed = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }
  if (!confirmed) return failed();

  const { data } = await supabase.auth.getUser();
  const { data: profile } = data.user
    ? await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle()
    : { data: null };
  return NextResponse.redirect(new URL(profile?.role === "admin" ? "/admin" : "/", request.url));
}
