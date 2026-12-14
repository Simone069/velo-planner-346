"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";
import { useUser } from "./useUser";

export default function TopBar() {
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
      {supabaseConfigured && (
        <nav>
          {user ? (
            <>
              <Link href="/routes">Saved routes</Link>
              <button type="button" className="linkbutton" onClick={signOut}>Sign out</button>
            </>
          ) : (
            <Link href="/login">Sign in</Link>
          )}
        </nav>
      )}
    </header>
  );
}
