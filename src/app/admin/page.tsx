import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Motion from "@/components/motion/Motion";
import TopBar from "@/components/TopBar";
import { supabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import RoleButton from "./RoleButton";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zurich" })
    : "never";

export default async function Admin() {
  if (!supabaseConfigured) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  // Anyone who is not an admin gets the same page as for an address that does not exist.
  const { data: me } = await supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
  if (me?.role !== "admin") notFound();

  const [users, logins] = await Promise.all([
    supabase.from("profiles").select("id, email, role, created_at, last_sign_in_at").order("last_sign_in_at", { ascending: false, nullsFirst: false }),
    supabase.from("login_events").select("id, email, created_at").order("created_at", { ascending: false }).limit(50),
  ]);
  const people = users.data ?? [];
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const recent = people.filter((u) => u.last_sign_in_at && new Date(u.last_sign_in_at).getTime() > dayAgo).length;

  return (
    <div className="theme-paper page">
      <Motion />
      <TopBar />
      <main>
        <div className="page-head">
          <p className="eyebrow"><b>/</b> Ledger</p>
          <h1>Admin</h1>
        </div>
        {(users.error || logins.error) && (
          <p className="error">Some data could not be loaded. Reload the page to try again.</p>
        )}

        <dl className="stats">
          <div><dt>Accounts</dt><dd>{people.length}</dd></div>
          <div><dt>Admins</dt><dd>{people.filter((u) => u.role === "admin").length}</dd></div>
          <div><dt>Signed in, last 24 h</dt><dd>{recent}</dd></div>
        </dl>

        <h2 className="ledger-title">Accounts</h2>
        <ul className="route-list admin-list">
          {people.map((u) => (
            <li key={u.id}>
              <div>
                <p className="who">
                  <strong>{u.email || "(no email)"}</strong>
                  {u.role === "admin" && <span className="badge">Admin</span>}
                  {u.id === auth.user.id && <span className="badge quiet">You</span>}
                </p>
                <p>Registered {when(u.created_at)}. Last sign-in: {when(u.last_sign_in_at)}.</p>
              </div>
              {u.id !== auth.user.id && <RoleButton id={u.id} email={u.email} admin={u.role === "admin"} />}
            </li>
          ))}
        </ul>

        <h2 className="ledger-title">Recent sign-ins</h2>
        {logins.data?.length ? (
          <ul className="route-list admin-log">
            {logins.data.map((l) => (
              <li key={l.id}><strong>{l.email || "(no email)"}</strong><span>{when(l.created_at)}</span></li>
            ))}
          </ul>
        ) : (
          <p className="hint">No sign-ins recorded yet.</p>
        )}
        <p className="hint">The last 50 successful sign-ins. Only the email and the time are kept.</p>
      </main>
    </div>
  );
}
