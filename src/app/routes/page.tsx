import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Motion from "@/components/motion/Motion";
import CopyLink from "@/components/CopyLink";
import TopBar from "@/components/TopBar";
import { formatDuration, formatKm } from "@/lib/format";
import { supabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import DeleteRoute from "./DeleteRoute";

export const metadata: Metadata = { title: "Saved routes" };

export default async function SavedRoutes() {
  if (!supabaseConfigured) redirect("/plan");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: routes, error } = await supabase
    .from("routes")
    .select("id, share_id, name, start_label, distance_m, duration_s, created_at")
    .order("created_at", { ascending: false });

  return (
    <div className="theme-paper page">
      <Motion />
      <TopBar />
      <main>
        <div className="page-head">
          <p className="eyebrow"><b>/</b> Your library{routes?.length ? ` · ${routes.length}` : ""}</p>
          <h1>Saved routes</h1>
        </div>
        {error ? (
          <p className="error">Your routes could not be loaded. Reload the page to try again.</p>
        ) : !routes.length ? (
          <div className="empty">
            <p className="lede">Nothing saved yet. Plan a ride and press save.</p>
            <Link className="btn" href="/plan">Plan your first route <span className="arrow" aria-hidden="true">→</span></Link>
          </div>
        ) : (
          <ul className="route-list">
            {routes.map((r) => (
              <li key={r.id} data-spot>
                <span className="figure num">{formatKm(r.distance_m)}<small>km</small></span>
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
