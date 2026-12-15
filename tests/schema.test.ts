import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// Runs the real migration in an embedded Postgres with a minimal stand-in for
// Supabase's roles and auth schema.
const ALICE = "00000000-0000-0000-0000-00000000000a";
const BOB = "00000000-0000-0000-0000-00000000000b";
const CAROL = "00000000-0000-0000-0000-00000000000c";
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
    create table auth.users (id uuid primary key, email text, last_sign_in_at timestamptz);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users (id, email) values ('${ALICE}', 'alice@example.com'), ('${BOB}', 'bob@example.com');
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

describe("roles and the sign-in log", () => {
  const role = async (id: string) =>
    (await db.query<{ role: string }>(`select role from public.profiles where id = '${id}'`)).rows[0]?.role;

  beforeAll(async () => {
    // The first admin is made by hand, as the migration says.
    await db.exec(`update public.profiles set role = 'admin' where email = 'alice@example.com'`);
  });

  it("gives existing and new accounts a profile with the role user", async () => {
    expect(await role(BOB)).toBe("user");
    await db.exec(`insert into auth.users (id, email) values ('${CAROL}', 'carol@example.com')`);
    expect(await role(CAROL)).toBe("user");
  });

  it("shows everyone only their own profile, and admins all of them", async () => {
    expect(await as("authenticated", BOB, "select id from public.profiles")).toHaveLength(1);
    expect(await as("authenticated", ALICE, "select id from public.profiles")).toHaveLength(3);
  });

  it("blocks anonymous access", async () => {
    await expect(as("anon", null, "select * from public.profiles")).rejects.toThrow(/permission denied/);
    await expect(as("anon", null, "select * from public.login_events")).rejects.toThrow(/permission denied/);
  });

  it("does not let a user make themselves admin", async () => {
    const rows = await as("authenticated", BOB, `update public.profiles set role = 'admin' where id = '${BOB}' returning id`);
    expect(rows).toHaveLength(0);
    expect(await role(BOB)).toBe("user");
  });

  it("does not let a user make someone else admin", async () => {
    const rows = await as("authenticated", BOB, `update public.profiles set role = 'admin' where id = '${CAROL}' returning id`);
    expect(rows).toHaveLength(0);
    expect(await role(CAROL)).toBe("user");
  });

  it("lets clients change nothing but the role", async () => {
    await expect(
      as("authenticated", ALICE, `update public.profiles set email = 'x@example.com' where id = '${BOB}'`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as("authenticated", ALICE, `insert into public.profiles (id, email, role) values (gen_random_uuid(), 'x@example.com', 'admin')`),
    ).rejects.toThrow(/permission denied/);
  });

  it("lets an admin promote and demote others, but not themselves", async () => {
    const up = await as("authenticated", ALICE, `update public.profiles set role = 'admin' where id = '${BOB}' returning id`);
    expect(up).toHaveLength(1);
    expect(await role(BOB)).toBe("admin");
    // Bob, now an admin, can act on Alice but not on himself.
    expect(await as("authenticated", BOB, `update public.profiles set role = 'user' where id = '${BOB}' returning id`)).toHaveLength(0);
    const down = await as("authenticated", BOB, `update public.profiles set role = 'user' where id = '${ALICE}' returning id`);
    expect(down).toHaveLength(1);
    // Put things back for the next tests.
    await as("authenticated", BOB, `update public.profiles set role = 'admin' where id = '${ALICE}'`);
    await as("authenticated", ALICE, `update public.profiles set role = 'user' where id = '${BOB}'`);
    expect(await role(ALICE)).toBe("admin");
    expect(await role(BOB)).toBe("user");
  });

  it("rejects a role that does not exist", async () => {
    await expect(
      as("authenticated", ALICE, `update public.profiles set role = 'owner' where id = '${BOB}'`),
    ).rejects.toThrow(/check constraint/);
  });

  it("logs a sign-in, for admins to read only", async () => {
    await db.exec(`update auth.users set last_sign_in_at = now() where id = '${BOB}'`);
    // A refresh that does not change the time is not a sign-in.
    await db.exec(`update auth.users set email = email where id = '${BOB}'`);
    const log = await as<{ email: string }>("authenticated", ALICE, "select email from public.login_events");
    expect(log.map((r) => r.email)).toEqual(["bob@example.com"]);
    expect(await as("authenticated", BOB, "select * from public.login_events")).toHaveLength(0);
    const [{ last_sign_in_at }] = await as<{ last_sign_in_at: string | null }>(
      "authenticated", BOB, "select last_sign_in_at from public.profiles",
    );
    expect(last_sign_in_at).not.toBeNull();
  });

  it("does not let clients write the log", async () => {
    await expect(
      as("authenticated", ALICE, `insert into public.login_events (user_id, email) values ('${BOB}', 'bob@example.com')`),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("access code lockout", () => {
  const CLIENT = "a".repeat(64);
  const OTHER = "b".repeat(64);
  const failed = (client: string) =>
    as<{ failures: number; locked_until: string | null }>("anon", null, `select * from public.access_failed('${client}', 3, 60)`);

  it("counts wrong codes and locks after the third", async () => {
    expect(await as("anon", null, `select public.access_locked('${CLIENT}') as until`)).toEqual([{ until: null }]);
    expect((await failed(CLIENT))[0]).toMatchObject({ failures: 1, locked_until: null });
    expect((await failed(CLIENT))[0]).toMatchObject({ failures: 2, locked_until: null });
    const [third] = await failed(CLIENT);
    expect(third.failures).toBe(3);
    expect(third.locked_until).not.toBeNull();
    const [{ until }] = await as<{ until: string | null }>("anon", null, `select public.access_locked('${CLIENT}') as until`);
    expect(until).not.toBeNull();
  });

  it("keeps other clients out of it", async () => {
    expect(await as("anon", null, `select public.access_locked('${OTHER}') as until`)).toEqual([{ until: null }]);
    expect((await failed(OTHER))[0]).toMatchObject({ failures: 1, locked_until: null });
  });

  it("starts counting again once the window has passed", async () => {
    await db.exec(`update public.access_failures set window_start = now() - interval '2 hours', locked_until = now() - interval '1 hour' where client = '${CLIENT}'`);
    expect(await as("anon", null, `select public.access_locked('${CLIENT}') as until`)).toEqual([{ until: null }]);
    expect((await failed(CLIENT))[0]).toMatchObject({ failures: 1, locked_until: null });
  });

  it("clears the count after a right code", async () => {
    await as("anon", null, `select public.access_cleared('${CLIENT}')`);
    expect((await failed(CLIENT))[0]).toMatchObject({ failures: 1 });
  });

  it("cannot be read or edited directly, and refuses odd arguments", async () => {
    await expect(as("anon", null, "select * from public.access_failures")).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", ALICE, "delete from public.access_failures")).rejects.toThrow(/permission denied/);
    await expect(as("anon", null, "select * from public.access_failed('short', 3, 60)")).rejects.toThrow(/invalid arguments/);
    await expect(as("anon", null, `select * from public.access_failed('${CLIENT}', 3, 100000)`)).rejects.toThrow(/invalid arguments/);
  });
});

