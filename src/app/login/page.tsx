import type { Metadata } from "next";
import { supabaseConfigured } from "@/lib/supabase/config";
import Motion from "@/components/motion/Motion";
import TopBar from "@/components/TopBar";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="theme-paper page">
      <Motion />
      <TopBar />
      <main>
        {supabaseConfigured ? (
          <LoginForm linkFailed={Boolean(error)} />
        ) : (
          <p>Accounts are not available: Supabase is not set up on this server.</p>
        )}
      </main>
    </div>
  );
}
