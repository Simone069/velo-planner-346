"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";
import { useIsAdmin, useUser } from "./useUser";

interface Props {
  /** On the planner page: toggles the planning panel. Elsewhere the link goes there. */
  onPlan?: () => void;
  planOpen?: boolean;
}

export default function TopBar({ onPlan, planOpen = false }: Props) {
  const user = useUser();
  const admin = useIsAdmin(user);
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  // The same links sit in the bar on wide screens and in a menu on phones.
  const links = (
    <>
      {user && <Link href="/routes">Saved routes</Link>}
      {admin && <Link href="/admin">Admin</Link>}
      {user ? (
        <button type="button" className="linkbutton" onClick={signOut}>Sign out</button>
      ) : (
        <Link href="/login">Sign in</Link>
      )}
    </>
  );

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
            <div className="nav-links">{links}</div>
            <div className="nav-menu" ref={menu}>
              <button
                type="button" className="menu-button" aria-label="Menu" aria-haspopup="menu"
                aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
              {menuOpen && (
                <div className="menu-sheet" role="menu" onClick={() => setMenuOpen(false)}>{links}</div>
              )}
            </div>
          </>
        )}
      </nav>
    </header>
  );
}
