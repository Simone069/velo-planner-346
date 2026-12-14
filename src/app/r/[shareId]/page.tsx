import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { supabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { SavedRoute } from "@/lib/types";
import SharedRoute from "./SharedRoute";

type Props = { params: Promise<{ shareId: string }> };

const load = cache(async (shareId: string) => {
  if (!supabaseConfigured || !/^[0-9a-f]{32}$/.test(shareId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_shared_route", { p_share_id: shareId });
  if (error) throw new Error(error.message);
  return (data as SavedRoute[])[0] ?? null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const route = await load((await params).shareId);
  return { title: route?.name ?? "Route not found", robots: { index: false } };
}

export default async function Page({ params }: Props) {
  const route = await load((await params).shareId);
  if (!route) notFound();
  return <SharedRoute route={route} />;
}
