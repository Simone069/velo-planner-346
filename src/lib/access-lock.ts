import "server-only";
import { createClient } from "@supabase/supabase-js";
import { sign } from "./access";
import { supabaseConfigured, supabaseKey, supabaseUrl } from "./supabase/config";

/** Wrong codes allowed before a visitor is locked out. */
export const MAX_FAILURES = 3;
/** How long the lockout lasts, and the time within which the wrong codes are counted. */
export const LOCK_MINUTES = 60;

export interface Attempts {
  locked: boolean;
  /** Wrong codes left before the lockout. */
  left: number;
  /** Minutes until the lockout ends, rounded up. */
  minutes: number;
}

const open: Attempts = { locked: false, left: MAX_FAILURES, minutes: 0 };
const minutesUntil = (until: number) => Math.max(1, Math.ceil((until - Date.now()) / 60_000));

/** The same visitor always gets the same key, which does not reveal the address and cannot be made by anyone else. */
export function clientKey(request: Request, secret: string): Promise<string> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  return sign(`veloroute:client:${ip}`, secret);
}

// Used when the database cannot be reached, and when there is no database. Per server instance only.
const local = new Map<string, { failures: number; since: number; until: number }>();

function localCheck(client: string): Attempts {
  const entry = local.get(client);
  if (!entry || entry.until <= Date.now()) return open;
  return { locked: true, left: 0, minutes: minutesUntil(entry.until) };
}

function localFail(client: string): Attempts {
  const now = Date.now();
  const window = LOCK_MINUTES * 60_000;
  let entry = local.get(client);
  if (!entry || now - entry.since >= window) entry = { failures: 0, since: now, until: 0 };
  entry.failures++;
  if (entry.failures >= MAX_FAILURES) entry.until = now + window;
  if (local.size > 5000) for (const [k, v] of local) if (v.until < now) local.delete(k);
  local.set(client, entry);
  return entry.until > now
    ? { locked: true, left: 0, minutes: minutesUntil(entry.until) }
    : { locked: false, left: MAX_FAILURES - entry.failures, minutes: 0 };
}

const database = () =>
  supabaseConfigured ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } }) : null;
const timeout = () => AbortSignal.timeout(4000);

/** Is this visitor locked out right now? */
export async function checkLock(client: string): Promise<Attempts> {
  const db = database();
  if (!db) return localCheck(client);
  const { data, error } = await db.rpc("access_locked", { p_client: client }).abortSignal(timeout());
  if (error) {
    console.error("access lock", error.message);
    return localCheck(client);
  }
  return data ? { locked: true, left: 0, minutes: minutesUntil(Date.parse(data)) } : open;
}

/** Counts a wrong code and says whether the visitor is now locked out. */
export async function recordFailure(client: string): Promise<Attempts> {
  const db = database();
  // The local count always runs too, so a database that fails to answer is no way around the limit.
  const fallback = localFail(client);
  if (!db) return fallback;
  const { data, error } = await db
    .rpc("access_failed", { p_client: client, p_max: MAX_FAILURES, p_minutes: LOCK_MINUTES })
    .abortSignal(timeout());
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) {
    console.error("access lock", error?.message ?? "no answer");
    return fallback;
  }
  return row.locked_until
    ? { locked: true, left: 0, minutes: minutesUntil(Date.parse(row.locked_until)) }
    : { locked: false, left: Math.max(0, MAX_FAILURES - row.failures), minutes: 0 };
}

/** A right code starts the count again. */
export async function clearFailures(client: string): Promise<void> {
  local.delete(client);
  const db = database();
  if (!db) return;
  const { error } = await db.rpc("access_cleared", { p_client: client }).abortSignal(timeout());
  if (error) console.error("access lock", error.message);
}
