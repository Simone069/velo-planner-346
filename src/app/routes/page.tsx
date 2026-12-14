import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import CopyLink from "@/components/CopyLink";
import TopBar from "@/components/TopBar";
import { formatDuration, formatKm } from "@/lib/format";
import { supabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import DeleteRoute from "./DeleteRoute";

export const metadata: Metadata = { title: "Saved routes" };

export default async function SavedRoutes() {
  if (!supabaseConfigured) redirect("/");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: routes, error } = await supabase
    .from("routes")
    .select("id, share_id, name, start_label, distance_m, duration_s, created_at")
    .order("created_at", { ascending: false });

  return (
    <div className="page">
      <TopBar />
      <main>
        <h1>Saved routes</h1>
        {error ? (
          <p className="error">Your routes could not be loaded. Reload the page to try again.</p>
        ) : !routes.length ? (
          <p>Nothing saved yet. <Link href="/">Plan your first route</Link>.</p>
        ) : (
          <ul className="route-list">
            {routes.map((r) => (
              <li key={r.id}>
                <span className="figure">{formatKm(r.distance_m)}<small>km</small></span>
                <div>
                  <Link className="name" href={`/r/${r.share_id}`}>{r.name}</Link>
                  <p>{r.start_label}</p>
                  <p>{formatDuration(r.duration_s)}, saved {new Date(r.created_at).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Europe/Zurich" })}</p>
                </div>
                <div className="route-actions">
                  <CopyLink path={`/r/${r.share_id}`} secondary />
                  <DeleteRoute id={r.id} name={r.name} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
