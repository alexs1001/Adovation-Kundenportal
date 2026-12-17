import { afterAll, describe, expect, it } from "vitest";
import { createFixture, expectDbError, inRollback, pool, type Fixture } from "./db";

afterAll(async () => {
  await pool.end();
});

/** Fixture + actor switch in one rolled-back transaction. */
function scenario(
  fn: (ctx: {
    f: Fixture;
    q: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
    fail: (sql: string, params?: unknown[]) => Promise<{ code?: string; message: string }>;
    as: Parameters<Parameters<typeof inRollback>[1]>[1];
  }) => Promise<void>,
) {
  return async () => {
    let f!: Fixture;
    await inRollback(
      async (db) => {
        f = await createFixture(db);
      },
      async (db, as) => {
        const q = async <T>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as T[];
        const fail = (sql: string, params: unknown[] = []) => expectDbError(db, sql, params);
        await fn({ f, q, fail, as });
      },
    );
  };
}

const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe("leads", () => {
  it(
    "client A sees only leads of client A",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      const rows = await q<{ id: string; client_id: string }>("select id, client_id from leads");
      expect(ids(rows)).toContain(f.leadA);
      expect(ids(rows)).not.toContain(f.leadB);
      expect(rows.every((r) => r.client_id === f.clientA)).toBe(true);
    }),
  );

  it(
    "client A cannot read a lead of client B by id",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      expect(await q("select * from leads where id = $1", [f.leadB])).toHaveLength(0);
    }),
  );

  it(
    "client A cannot update or delete leads of client B",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      expect(await q("update leads set status = 'lost' where id = $1 returning id", [f.leadB])).toHaveLength(
        0,
      );
      expect(await q("delete from leads where id = $1 returning id", [f.leadB])).toHaveLength(0);

      await as({ kind: "user", id: f.adminId });
      const [lead] = await q<{ status: string }>("select status from leads where id = $1", [f.leadB]);
      expect(lead?.status).toBe("new");
    }),
  );

  it(
    "client A cannot move its own lead to client B",
    scenario(async ({ f, fail, as }) => {
      await as({ kind: "user", id: f.userA });
      const err = await fail("update leads set client_id = $1 where id = $2", [f.clientB, f.leadA]);
      expect(err.code).toBe("42501");
    }),
  );

  it(
    "client A can change status, deal_value and closed_at of its own lead",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      const rows = await q<{ status: string; deal_value: string }>(
        "update leads set status = 'won', deal_value = 9800.50, closed_at = now() where id = $1 returning status, deal_value",
        [f.leadA],
      );
      expect(rows).toEqual([{ status: "won", deal_value: "9800.50" }]);
    }),
  );

  it(
    "client A cannot change contact data or origin of its own lead",
    scenario(async ({ f, fail, as }) => {
      await as({ kind: "user", id: f.userA });
      for (const sql of [
        "update leads set name = 'Anders' where id = $1",
        "update leads set phone = '000' where id = $1",
        "update leads set gclid = 'fake' where id = $1",
        "update leads set is_test = true where id = $1",
      ]) {
        const err = await fail(sql, [f.leadA]);
        expect(err.code).toBe("42501");
      }
    }),
  );

  it(
    "clients cannot insert or delete leads",
    scenario(async ({ f, q, fail, as }) => {
      await as({ kind: "user", id: f.userA });
      const err = await fail("insert into leads (client_id, name) values ($1, 'X')", [f.clientA]);
      expect(err.code).toBe("42501");
      expect(await q("delete from leads where id = $1 returning id", [f.leadA])).toHaveLength(0);
    }),
  );

  it(
    "admin sees and can edit all leads",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.adminId });
      const rows = await q<{ id: string }>("select id from leads where id = any($1)", [[f.leadA, f.leadB]]);
      expect(ids(rows).sort()).toEqual([f.leadA, f.leadB].sort());
      expect(
        await q("update leads set name = 'Korrigiert' where id = $1 returning id", [f.leadB]),
      ).toHaveLength(1);
    }),
  );

  it(
    "anonymous requests have no access",
    scenario(async ({ fail, as }) => {
      await as({ kind: "anon" });
      for (const table of ["leads", "lead_events", "clients", "api_keys", "profiles"]) {
        const err = await fail(`select * from ${table}`);
        expect(err.code).toBe("42501");
      }
    }),
  );

  it(
    "a logged-in user without profile sees nothing",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userNoProfile });
      expect(await q("select id from leads")).toHaveLength(0);
      expect(await q("select id from clients")).toHaveLength(0);
      expect(await q("select id from lead_events")).toHaveLength(0);
    }),
  );
});

describe("lead_events", () => {
  it(
    "client A reads history only of its own leads",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      const rows = await q<{ id: string }>("select id from lead_events");
      expect(ids(rows)).toContain(f.eventA);
      expect(ids(rows)).not.toContain(f.eventB);
    }),
  );

  it(
    "client A can add a note to its own lead",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      const rows = await q(
        "insert into lead_events (lead_id, type, note, actor) values ($1, 'note', 'Angerufen', $2) returning id",
        [f.leadA, f.userA],
      );
      expect(rows).toHaveLength(1);
    }),
  );

  it(
    "client A cannot add events to leads of client B or in someone else's name",
    scenario(async ({ f, fail, as }) => {
      await as({ kind: "user", id: f.userA });
      const cases: [string, unknown[]][] = [
        [
          "insert into lead_events (lead_id, type, note, actor) values ($1, 'note', 'x', $2)",
          [f.leadB, f.userA],
        ],
        [
          "insert into lead_events (lead_id, type, note, actor) values ($1, 'note', 'x', $2)",
          [f.leadA, f.userB],
        ],
        ["insert into lead_events (lead_id, type, note, actor) values ($1, 'note', 'x', null)", [f.leadA]],
        ["insert into lead_events (lead_id, type, actor) values ($1, 'email_sent', $2)", [f.leadA, f.userA]],
      ];
      for (const [sql, params] of cases) {
        expect((await fail(sql, params)).code).toBe("42501");
      }
    }),
  );

  it(
    "history is append-only for clients",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      expect(
        await q("update lead_events set note = 'geändert' where id = $1 returning id", [f.eventA]),
      ).toHaveLength(0);
      expect(await q("delete from lead_events where id = $1 returning id", [f.eventA])).toHaveLength(0);
    }),
  );
});

describe("clients", () => {
  it(
    "client A reads only its own client record and cannot change it",
    scenario(async ({ f, q, fail, as }) => {
      await as({ kind: "user", id: f.userA });
      const rows = await q<{ id: string }>("select id from clients");
      expect(ids(rows)).toEqual([f.clientA]);
      expect(await q("update clients set name = 'X' where id = $1 returning id", [f.clientA])).toHaveLength(
        0,
      );
      expect((await fail("insert into clients (name, slug) values ('X', 'x-neu')")).code).toBe("42501");
    }),
  );

  it(
    "admin reads and manages all clients",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.adminId });
      const rows = await q<{ id: string }>("select id from clients where id = any($1)", [
        [f.clientA, f.clientB],
      ]);
      expect(rows).toHaveLength(2);
      expect(
        await q("insert into clients (name, slug) values ('Neu', $1) returning id", [
          `neu-${f.clientA.slice(0, 8)}`,
        ]),
      ).toHaveLength(1);
    }),
  );
});

describe("deleting a client", () => {
  it(
    "client users cannot delete clients",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      expect(await q("delete from clients where id = $1 returning id", [f.clientA])).toHaveLength(0);
      expect(await q("delete from clients where id = $1 returning id", [f.clientB])).toHaveLength(0);
    }),
  );

  it(
    "admin deletes a client in the portal's order: logins, leads, client",
    scenario(async ({ f, q, fail, as }) => {
      await as({ kind: "user", id: f.adminId });
      // Leads (and logins) still reference the client, so it cannot go first.
      expect((await fail("delete from clients where id = $1", [f.clientA])).code).toBe("23503");

      // Logins are removed through the auth admin API (service role) in the app.
      await q("reset role");
      await q("delete from auth.users where id in (select id from public.profiles where client_id = $1)", [
        f.clientA,
      ]);

      await as({ kind: "user", id: f.adminId });
      await q("delete from leads where client_id = $1", [f.clientA]);
      expect(await q("delete from clients where id = $1 returning id", [f.clientA])).toHaveLength(1);
      expect(await q("select id from api_keys where client_id = $1", [f.clientA])).toHaveLength(0);
      expect(await q("select id from lead_events where id = $1", [f.eventA])).toHaveLength(0);
      // Client B is untouched.
      expect(await q("select id from leads where id = $1", [f.leadB])).toHaveLength(1);
    }),
  );
});

describe("api_keys", () => {
  it(
    "clients can never read or create api keys",
    scenario(async ({ f, q, fail, as }) => {
      await as({ kind: "user", id: f.userA });
      expect(await q("select * from api_keys")).toHaveLength(0);
      const err = await fail("insert into api_keys (client_id, key_hash, key_prefix) values ($1, 'h', 'p')", [
        f.clientA,
      ]);
      expect(err.code).toBe("42501");
    }),
  );

  it(
    "admin reads api keys",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.adminId });
      expect(await q("select id from api_keys where id = $1", [f.keyA])).toHaveLength(1);
    }),
  );
});

describe("profiles", () => {
  it(
    "client A reads only its own profile",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      const rows = await q<{ id: string }>("select id from profiles");
      expect(ids(rows)).toEqual([f.userA]);
    }),
  );

  it(
    "client A cannot promote itself to admin or switch client",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.userA });
      expect(
        await q("update profiles set role = 'admin' where id = $1 returning id", [f.userA]),
      ).toHaveLength(0);
      expect(
        await q("update profiles set client_id = $1 where id = $2 returning id", [f.clientB, f.userA]),
      ).toHaveLength(0);
    }),
  );

  it(
    "admin reads all profiles",
    scenario(async ({ f, q, as }) => {
      await as({ kind: "user", id: f.adminId });
      const rows = await q<{ id: string }>("select id from profiles where id = any($1)", [
        [f.adminId, f.userA, f.userB],
      ]);
      expect(rows).toHaveLength(3);
    }),
  );
});
