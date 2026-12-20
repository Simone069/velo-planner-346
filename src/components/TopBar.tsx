"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";
import { useIsAdmin, useUser } from "./useUser";

interface Props {
  /** On the planner page: toggles the planning panel. Elsewhere the button goes there. */
  onPlan?: () => void;
  planOpen?: boolean;
  /** The label of the main button. */
  planLabel?: string;
}

export function Wordmark() {
  return (
    <Link href="/" className="wordmark" aria-label="Veloroute, home">
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
        <path d="M4.5 16.5C7 6 14 5 17.5 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="4.5" cy="16.5" r="3" fill="var(--signal)" />
        <path d="m15 4.5 3.2 3.6-4.8 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Veloroute</span>
    </Link>
  );
}

export default function TopBar({ onPlan, planOpen = false, planLabel = "Plan a route" }: Props) {
  const user = useUser();
  const admin = useIsAdmin(user);
  const router = useRouter();
  const path = usePathname();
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

  const here = (href: string) => (path === href ? ({ "aria-current": "page" } as const) : {});

  // The same links sit in the bar on wide screens and in a menu on phones.
  const links = (
    <>
      {user && <Link href="/routes" {...here("/routes")}>Saved routes</Link>}
      {admin && <Link href="/admin" {...here("/admin")}>Admin</Link>}
      {user ? (
        <button type="button" className="linkbutton" onClick={signOut}>Sign out</button>
      ) : supabaseConfigured ? (
        <Link href="/login" {...here("/login")}>Sign in</Link>
      ) : null}
    </>
  );

  return (
    <header className="bar">
      <Wordmark />
      <nav aria-label="Main">
        <div className="nav-links">{links}</div>
        {onPlan ? (
          <button
            type="button" className={`btn sm${planOpen ? " ghost" : ""}`}
            aria-expanded={planOpen} aria-controls="planner-rail" onClick={onPlan}
          >
            {planOpen ? "Hide planner" : "Show planner"}
          </button>
        ) : (
          <Link href="/plan" className="btn sm" data-magnetic="28" {...here("/plan")}>
            {planLabel}
          </Link>
        )}
        {supabaseConfigured && (
          <div className="nav-menu" ref={menu}>
            <button
              type="button" className="menu-button" aria-label="Menu" aria-haspopup="menu"
              aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" aria-hidden="true">
                <path d="M4 8h16M4 16h16" />
              </svg>
            </button>
            {menuOpen && (
              <div className="menu-sheet" role="menu" onClick={() => setMenuOpen(false)}>{links}</div>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
