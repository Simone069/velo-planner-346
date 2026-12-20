import type { Metadata } from "next";
import { Wordmark } from "@/components/TopBar";

export const metadata: Metadata = { title: "Access code" };

const number = (value: string | undefined, max: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};

function message(error: string | undefined, left: string | undefined, minutes: string | undefined): string | null {
  switch (error) {
    case "wrong": {
      const n = number(left, 3);
      return n === null ? "That code is not correct."
        : `That code is not correct. ${n} ${n === 1 ? "attempt" : "attempts"} left.`;
    }
    case "locked": {
      const m = number(minutes, 1440);
      return `Too many wrong codes. Entering a code is locked${m ? ` for about ${m} more ${m === 1 ? "minute" : "minutes"}` : ""}.`;
    }
    case "wait": return "Too many attempts. Wait a minute and try again.";
    case "setup": return "The access code is not set up. Add APP_ACCESS_CODE and APP_ACCESS_SECRET on the server and redeploy.";
    default: return null;
  }
}

export default async function Access({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; left?: string; minutes?: string }>;
}) {
  const { error, left, minutes } = await searchParams;
  const text = message(error, left, minutes);
  return (
    <div className="theme-ink gate">
      <header className="bar"><Wordmark /></header>
      <main className="gate-main">
        <p className="eyebrow"><b>/</b> Access code</p>
        <div className="split">
          <h1>
            <span style={{ display: "block" }}>Six digits</span>
            <span className="accent">to ride.</span>
          </h1>
          <form className="form" method="post" action="/api/access">
            <div>
              <label htmlFor="code" className="eyebrow">6-digit code</label>
              <input
                id="code" name="code" className="field code" inputMode="numeric" pattern="[0-9]{6}"
                maxLength={6} autoComplete="off" required autoFocus aria-describedby={text ? "code-error" : undefined}
              />
            </div>
            <button className="btn">Open planner <span className="arrow" aria-hidden="true">→</span></button>
            {text && <p className="error" id="code-error" role="alert">{text}</p>}
          </form>
        </div>
      </main>
      <footer className="foot"><span>Veloroute</span><span>Routing © openrouteservice</span></footer>
    </div>
  );
}
