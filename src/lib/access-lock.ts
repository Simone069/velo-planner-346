import "server-only";
import { createClient } from "@supabase/supabase-js";
import { sign } from "./access";
import { supabaseConfigured, supabaseKey, supabaseUrl } from "./supabase/config";

/** Wrong codes allowed before a visitor is locked out. */
export const MAX_FAILURES = 3;
/** Wrong codes from all visitors together, so that a forged address cannot be used to try again and again. */
export const MAX_FAILURES_EVERYONE = 30;
/** How long a lockout lasts, and the time within which the wrong codes are counted. */
export const LOCK_MINUTES = 15;

export interface Attempts {
  locked: boolean;
  /** Wrong codes left before the lockout. */
  left: number;
  /** Minutes until the lockout ends, rounded up. */
  minutes: number;
}

/** The keys under which a visitor's wrong codes are counted: one for the visitor, one for everyone. */
export interface Keys {
  client: string;
  everyone: string;
}

/** Keys do not reveal the address, and nobody without the secret can make the key of another visitor. */
export async function visitorKeys(request: Request, secret: string): Promise<Keys> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  return { client: await sign(`veloroute:client:${ip}`, secret), everyone: await sign("veloroute:everyone", secret) };
}

const minutesUntil = (until: number) => Math.max(1, Math.ceil((until - Date.now()) / 60_000));

// What a count says: how many wrong codes, and until when the key is locked (milliseconds, 0 if not).
interface Count {
  failures: number;
  until: number;
}

// Used when the database cannot be reached, and when there is no database. Per server instance only.
const local = new Map<string, { failures: number; since: number; until: number }>();

function localLocked(key: string): number {
  const until = local.get(key)?.until ?? 0;
  return until > Date.now() ? until : 0;
}

function localFail(key: string, max: number): Count {
  const now = Date.now();
  const window = LOCK_MINUTES * 60_000;
  let entry = local.get(key);
  if (!entry || now - entry.since >= window) entry = { failures: 0, since: now, until: 0 };
  entry.failures++;
  if (entry.failures >= max) entry.until = now + window;
  if (local.size > 5000) for (const [k, v] of local) if (v.until < now && k.length === 64) local.delete(k);
  local.set(key, entry);
  return { failures: entry.failures, until: entry.until > now ? entry.until : 0 };
}

const database = () =>
  supabaseConfigured ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } }) : null;
const timeout = () => AbortSignal.timeout(4000);

async function lockedUntil(key: string): Promise<number> {
  const db = database();
  if (!db) return localLocked(key);
  const { data, error } = await db.rpc("access_locked", { p_client: key }).abortSignal(timeout());
  if (error) {
    console.error("access lock", error.message);
    return localLocked(key);
  }
  return data ? Date.parse(data) : 0;
}

async function countFailure(key: string, max: number): Promise<Count> {
  // The local count always runs too, so a database that fails to answer is no way around the limit.
  const fallback = localFail(key, max);
  const db = database();
  if (!db) return fallback;
  const { data, error } = await db
    .rpc("access_failed", { p_client: key, p_max: max, p_minutes: LOCK_MINUTES })
    .abortSignal(timeout());
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) {
    console.error("access lock", error?.message ?? "no answer");
    return fallback;
  }
  return { failures: row.failures, until: row.locked_until ? Date.parse(row.locked_until) : 0 };
}

const state = (client: Count, everyone: Count): Attempts => {
  const until = Math.max(client.until, everyone.until);
  return until
    ? { locked: true, left: 0, minutes: minutesUntil(until) }
    : { locked: false, left: Math.max(0, MAX_FAILURES - client.failures), minutes: 0 };
};

/** Is this visitor locked out right now, by their own wrong codes or by the ceiling for everyone? */
export async function checkLock(keys: Keys): Promise<Attempts> {
  const [client, everyone] = await Promise.all([lockedUntil(keys.client), lockedUntil(keys.everyone)]);
  return state({ failures: 0, until: client }, { failures: 0, until: everyone });
}

/** Counts a wrong code and says whether the visitor is now locked out. */
export async function recordFailure(keys: Keys): Promise<Attempts> {
  const [client, everyone] = await Promise.all([
    countFailure(keys.client, MAX_FAILURES),
    countFailure(keys.everyone, MAX_FAILURES_EVERYONE),
  ]);
  return state(client, everyone);
}

/** A right code starts the visitor's own count again. The count for everyone stays. */
export async function clearFailures(keys: Keys): Promise<void> {
  local.delete(keys.client);
  const db = database();
  if (!db) return;
  const { error } = await db.rpc("access_cleared", { p_client: keys.client }).abortSignal(timeout());
  if (error) console.error("access lock", error.message);
}
