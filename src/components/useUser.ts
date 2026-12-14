"use client";

import type { User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";

export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    if (!supabaseConfigured) return;
    const { data } = createClient().auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

/** Whether the signed-in user is an admin. Only decides what is shown: the server and the database check again. */
export function useIsAdmin(user: User | null) {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    setAdmin(false);
    if (!user || !supabaseConfigured) return;
    let stale = false;
    createClient()
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!stale) setAdmin(data?.role === "admin");
      });
    return () => {
      stale = true;
    };
  }, [user?.id]);
  return admin;
}
