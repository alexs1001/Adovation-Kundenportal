import { randomUUID } from "node:crypto";
import pg from "pg";

/**
 * Connection to the local Supabase Postgres (`supabase start` exposes it on
 * port 54322). Override with SUPABASE_DB_URL, e.g. for CI or a plain Postgres
 * prepared with scripts/db/supabase-shim.sql.
 */
export const DB_URL =
  process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export type Db = pg.PoolClient;

export const pool = new pg.Pool({ connectionString: DB_URL, max: 4 });

export type Actor = { kind: "anon" } | { kind: "user"; id: string };

/**
 * Runs `fn` inside a transaction that is always rolled back, so tests never
 * leave data behind. `setup` runs as the superuser (fixtures), `fn` runs as
 * the given actor with RLS in force, exactly like a PostgREST request.
 */
export async function inRollback(
  setup: (db: Db) => Promise<void>,
  fn: (db: Db, as: (actor: Actor) => Promise<void>) => Promise<void>,
): Promise<void> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await setup(db);
    const as = async (actor: Actor) => {
      await db.query("reset role");
      if (actor.kind === "anon") {
        await db.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ role: "anon" }),
        ]);
        await db.query("set local role anon");
      } else {
        await db.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ sub: actor.id, role: "authenticated" }),
        ]);
        await db.query("set local role authenticated");
      }
    };
    await fn(db, as);
  } finally {
    await db.query("rollback").catch(() => undefined);
    db.release();
  }
}

/** Runs a statement in a savepoint so an expected error does not abort the test transaction. */
export async function expectDbError(
  db: Db,
  sql: string,
  params: unknown[] = [],
): Promise<{ code?: string; message: string }> {
  await db.query("savepoint expect_error");
  try {
    await db.query(sql, params);
  } catch (error) {
    await db.query("rollback to savepoint expect_error");
    const e = error as { code?: string; message: string };
    return { code: e.code, message: e.message };
  }
  await db.query("release savepoint expect_error");
  throw new Error(`Expected statement to fail: ${sql}`);
}

export interface Fixture {
  clientA: string;
  clientB: string;
  adminId: string;
  userA: string;
  userB: string;
  userNoProfile: string;
  leadA: string;
  leadB: string;
  eventA: string;
  eventB: string;
  keyA: string;
}

/** Two clients with one user and one lead each, plus an admin. */
export async function createFixture(db: Db): Promise<Fixture> {
  const f: Fixture = {
    clientA: randomUUID(),
    clientB: randomUUID(),
    adminId: randomUUID(),
    userA: randomUUID(),
    userB: randomUUID(),
    userNoProfile: randomUUID(),
    leadA: randomUUID(),
    leadB: randomUUID(),
    eventA: randomUUID(),
    eventB: randomUUID(),
    keyA: randomUUID(),
  };
  const suffix = f.clientA.slice(0, 8);

  for (const id of [f.adminId, f.userA, f.userB, f.userNoProfile]) {
    await db.query(
      `insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
         raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
         confirmation_token, recovery_token, email_change_token_new, email_change)
       values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, '',
         '{}', '{}', now(), now(), '', '', '', '')`,
      [id, `${id}@rls-test.example`],
    );
  }

  await db.query(
    `insert into public.clients (id, name, slug) values
       ($1, 'RLS Kunde A', $3), ($2, 'RLS Kunde B', $4)`,
    [f.clientA, f.clientB, `rls-a-${suffix}`, `rls-b-${suffix}`],
  );
  await db.query(
    `insert into public.profiles (id, role, client_id) values
       ($1, 'admin', null), ($2, 'client', $4), ($3, 'client', $5)`,
    [f.adminId, f.userA, f.userB, f.clientA, f.clientB],
  );
  await db.query(
    `insert into public.api_keys (id, client_id, key_hash, key_prefix) values ($1, $2, $3, 'adv_live')`,
    [f.keyA, f.clientA, `rls-test-hash-${f.keyA}`],
  );
  await db.query(
    `insert into public.leads (id, client_id, name, phone, email) values
       ($1, $3, 'Lead A', '0170 1', 'a@example.de'),
       ($2, $4, 'Lead B', '0170 2', 'b@example.de')`,
    [f.leadA, f.leadB, f.clientA, f.clientB],
  );
  await db.query(
    `insert into public.lead_events (id, lead_id, type, note) values
       ($1, $3, 'note', 'Notiz A'), ($2, $4, 'note', 'Notiz B')`,
    [f.eventA, f.eventB, f.leadA, f.leadB],
  );
  return f;
}
