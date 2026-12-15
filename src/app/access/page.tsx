import type { Metadata } from "next";

export const metadata: Metadata = { title: "Access code" };

const ERRORS: Record<string, string> = {
  wrong: "That code is not correct. Three wrong codes lock you out for 15 minutes.",
  wait: "Too many wrong codes. Try again in 15 minutes.",
  setup: "No access code is set. Add APP_ACCESS_CODE on the server and redeploy.",
};

export default async function Access({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="page">
      <header className="top"><span className="wordmark">Veloroute</span></header>
      <main>
        <h1>Enter your access code</h1>
        <form className="form" method="post" action="/api/access">
          <div>
            <label htmlFor="code">6-digit code</label>
            <input
              id="code" name="code" className="field code" inputMode="numeric" pattern="[0-9]{6}"
              maxLength={6} autoComplete="off" required autoFocus
            />
          </div>
          <button className="button">Open planner</button>
          {error && ERRORS[error] && <p className="error" role="alert">{ERRORS[error]}</p>}
        </form>
      </main>
    </div>
  );
}
