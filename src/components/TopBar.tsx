"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";
import { useUser } from "./useUser";

interface Props {
  /** On the planner page: toggles the planning panel. Elsewhere the link goes there. */
  onPlan?: () => void;
  planOpen?: boolean;
}

export default function TopBar({ onPlan, planOpen = false }: Props) {
  const user = useUser();
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="top">
      <Link href="/" className="wordmark">Veloroute</Link>
      <nav aria-label="Main">
        {onPlan ? (
          <button
            type="button" className={`navbutton${planOpen ? " active" : ""}`}
            aria-expanded={planOpen} aria-controls="planner-rail" onClick={onPlan}
          >
            Plan route
          </button>
        ) : (
          <Link href="/" className="navbutton">Plan route</Link>
        )}
        {supabaseConfigured && (
          <>
            {user && <Link href="/routes">Saved routes</Link>}
            {user ? (
              <button type="button" className="linkbutton" onClick={signOut}>Sign out</button>
            ) : (
              <Link href="/login">Sign in</Link>
            )}
          </>
        )}
      </nav>
    </header>
  );
}
