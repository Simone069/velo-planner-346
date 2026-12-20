"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { siteUrl } from "@/lib/supabase/config";

export default function LoginForm({ linkFailed }: { linkFailed: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    linkFailed ? "That confirmation link did not work. If your account is already confirmed, sign in." : "",
  );
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setError("");
    setMessage("");
    const auth = createClient().auth;
    const { data, error: authError } =
      mode === "in"
        ? await auth.signInWithPassword({ email, password })
        : await auth.signUp({
            email, password,
            options: { emailRedirectTo: `${siteUrl || window.location.origin}/auth/confirm` },
          });
    setBusy(false);
    if (authError) return setError(authError.message);
    if (!data.session) return setMessage(`Check ${email} for a link to confirm your account.`);
    // Admins land on the admin page, everyone else on the planner.
    const { data: profile } = await createClient()
      .from("profiles").select("role").eq("id", data.session.user.id).maybeSingle();
    router.push(profile?.role === "admin" ? "/admin" : "/plan");
    router.refresh();
  }

  return (
    <>
      <div className="split">
      <div className="page-head">
        <p className="eyebrow"><b>/</b> Account</p>
        <h1>{mode === "in" ? <>Welcome <span style={{ color: "var(--signal-text)" }}>back.</span></> : <>Keep your <span style={{ color: "var(--signal-text)" }}>routes.</span></>}</h1>
        <p className="lede">Planning needs no account. An account lets you save routes, share them by link and find them again.</p>
      </div>
      <form className="form" onSubmit={submit}>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" className="field" autoComplete="email" required />
        </div>
        <div>
          <label htmlFor="password">Password</label>
          <input
            id="password" name="password" type="password" className="field" required minLength={8}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
          />
        </div>
        <button className={`btn${busy ? " is-busy" : ""}`} disabled={busy}>
          {busy ? "One moment" : mode === "in" ? "Sign in" : "Create account"}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="ok" role="status">{message}</p>}
        <p>
          <button type="button" className="linkbutton" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(""); setMessage(""); }}>
            {mode === "in" ? "No account yet? Create one" : "Already have an account? Sign in"}
          </button>
        </p>
      </form>
      </div>
    </>
  );
}
