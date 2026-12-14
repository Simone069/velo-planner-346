import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// Runs the real migration in an embedded Postgres with a minimal stand-in for
// Supabase's roles and auth schema.
const ALICE = "00000000-0000-0000-0000-00000000000a";
const BOB = "00000000-0000-0000-0000-00000000000b";
let db: PGlite;

const folder = new URL("../supabase/migrations/", import.meta.url);
const migration = readdirSync(folder)
  .sort()
  .map((file) => readFileSync(new URL(file, folder), "utf8"))
  .join("\n");

async function as<T>(role: "anon" | "authenticated", user: string | null, sql: string) {
  await db.exec(`reset role; select set_config('test.uid', '${user ?? ""}', false); set role ${role};`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role");
  }
}

const insert = (user: string) => `
  insert into public.routes (user_id, name, start_label, start_lng, start_lat,
    target_distance_m, distance_m, duration_s, geometry)
  values ('${user}', 'Loop', 'Bern', 7.44, 46.95, 30000, 30500, 5400,
    '[[7.44,46.95],[7.45,46.96]]')`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${ALICE}'), ('${BOB}');
  `);
  await db.exec(migration);
  await as("authenticated", ALICE, insert(ALICE));
});

describe("routes table security", () => {
  it("lets owners see their routes and nobody else's", async () => {
    expect(await as("authenticated", ALICE, "select * from public.routes")).toHaveLength(1);
    expect(await as("authenticated", BOB, "select * from public.routes")).toHaveLength(0);
  });

  it("blocks anonymous table access", async () => {
    await expect(as("anon", null, "select * from public.routes")).rejects.toThrow(/permission denied/);
  });

  it("blocks saving on behalf of someone else", async () => {
    await expect(as("authenticated", BOB, insert(ALICE))).rejects.toThrow(/row-level security/);
  });

  it("does not let clients choose the share id", async () => {
    const sql = insert(ALICE).replace("(user_id,", "(share_id, user_id,").replace("values (", "values ('guessable', ");
    await expect(as("authenticated", ALICE, sql)).rejects.toThrow(/permission denied/);
  });

  it("rejects geometry that is not a list of coordinates", async () => {
    for (const bad of ["[1,2]", '[[1],[2]]', '[["a","b"],["c","d"]]']) {
      const sql = insert(ALICE).replace("[[7.44,46.95],[7.45,46.96]]", bad);
      await expect(as("authenticated", ALICE, sql)).rejects.toThrow(/check constraint/);
    }
  });

  it("accepts 2000 km with an end point, but not half an end point", async () => {
    const base = insert(BOB).replace("30000, 30500", "2000000, 2010000");
    const full = base.replace("geometry)", "geometry, end_label, end_lng, end_lat)").replace("]]')", "]]', 'Chur', 9.5, 46.8)");
    await as("authenticated", BOB, full);
    const half = base.replace("geometry)", "geometry, end_lng)").replace("]]')", "]]', 9.5)");
    await expect(as("authenticated", BOB, half)).rejects.toThrow(/routes_end_complete/);
  });

  it("does not let another user delete a route", async () => {
    await as("authenticated", BOB, "delete from public.routes");
    expect(await as("authenticated", ALICE, "select * from public.routes")).toHaveLength(1);
  });

  it("serves a shared route by id to anonymous visitors, without the owner", async () => {
    const [{ share_id }] = await as<{ share_id: string }>("authenticated", ALICE, "select share_id from public.routes");
    expect(share_id).toMatch(/^[0-9a-f]{32}$/);
    const rows = await as<Record<string, unknown>>("anon", null, `select * from public.get_shared_route('${share_id}')`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveProperty("user_id");
    expect(await as("anon", null, "select * from public.get_shared_route('nope')")).toHaveLength(0);
  });
});
