import { afterAll, describe, expect, it } from "vitest";
import { createFixture, expectDbError, inRollback, pool } from "./db";

afterAll(async () => {
  await pool.end();
});

describe("set_lead_status", () => {
  it("changes status, sets closed_at and deal_value and writes history in the caller's name", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.userA });
        await db.query("select set_lead_status($1, 'won', 4200)", [f.leadA]);
        const [lead] = (
          await db.query("select status, deal_value, closed_at from leads where id = $1", [f.leadA])
        ).rows;
        expect(lead.status).toBe("won");
        expect(lead.deal_value).toBe("4200.00");
        expect(lead.closed_at).not.toBeNull();

        const events = (
          await db.query(
            "select from_status, to_status, actor from lead_events where lead_id = $1 and type = 'status_change'",
            [f.leadA],
          )
        ).rows;
        expect(events).toEqual([{ from_status: "new", to_status: "won", actor: f.userA }]);

        await db.query("select set_lead_status($1, 'contacted')", [f.leadA]);
        const [reopened] = (
          await db.query("select deal_value, closed_at from leads where id = $1", [f.leadA])
        ).rows;
        expect(reopened).toEqual({ deal_value: null, closed_at: null });
      },
    );
  });

  it("refuses leads of another client and deal values outside 'won'", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.userA });
        expect((await expectDbError(db, "select set_lead_status($1, 'lost')", [f.leadB])).code).toBe("P0002");
        expect((await expectDbError(db, "select set_lead_status($1, 'lost', 10)", [f.leadA])).code).toBe(
          "22023",
        );
      },
    );
  });
});

describe("set_lead_status with a note", () => {
  it("stores the note on the history entry, e.g. for changes via e-mail link", async () => {
    await inRollback(
      async () => undefined,
      async (db) => {
        const f = await createFixture(db);
        await db.query("set local role service_role");
        await db.query("select set_lead_status($1, 'contacted', null, 'Per Link aus der E-Mail')", [f.leadA]);
        await db.query("reset role");
        const events = (
          await db.query(
            "select to_status, note, actor from lead_events where lead_id = $1 and type = 'status_change'",
            [f.leadA],
          )
        ).rows;
        expect(events).toEqual([{ to_status: "contacted", note: "Per Link aus der E-Mail", actor: null }]);
      },
    );
  });
});

describe("lead_report and lead_monthly", () => {
  async function seed(
    db: Parameters<Parameters<typeof inRollback>[1]>[0],
    f: Awaited<ReturnType<typeof createFixture>>,
  ) {
    await db.query(
      `insert into leads (client_id, name, status, deal_value, is_test, created_at) values
         ($1, 'Won', 'won', 1000, false, now() - interval '2 days'),
         ($1, 'Spam', 'invalid', null, false, now() - interval '2 days'),
         ($1, 'Test', 'new', null, true, now()),
         ($1, 'Alt', 'lost', null, false, now() - interval '400 days'),
         ($2, 'Won B', 'won', 5000, false, now())`,
      [f.clientA, f.clientB],
    );
    // First reaction on lead A after 30 minutes.
    await db.query("update leads set created_at = now() - interval '1 hour' where id = $1", [f.leadA]);
    await db.query(
      `insert into lead_events (lead_id, type, from_status, to_status, created_at)
       values ($1, 'status_change', 'new', 'contacted', now() - interval '30 minutes')`,
      [f.leadA],
    );
    await db.query("update leads set status = 'contacted' where id = $1", [f.leadA]);
  }

  it("gives a client only its own figures", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await seed(db, f);
        await as({ kind: "user", id: f.userA });
        const rows = (await db.query("select * from lead_report(null, now() - interval '30 days', null)"))
          .rows;
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          client_id: f.clientA,
          total: "2",
          invalid: "1",
          contacted: "2",
          won: "1",
          won_value: "1000.00",
          avg_first_response_minutes: "30",
        });
        // Asking for client B explicitly returns nothing.
        expect((await db.query("select * from lead_report($1)", [f.clientB])).rows).toEqual([]);

        const months = (await db.query("select * from lead_monthly(null, 3)")).rows;
        expect(months).toHaveLength(3);
        // Lead A and "Won" are recent; test, invalid and 400-day-old leads do not count.
        expect(months.reduce((sum, m) => sum + Number(m.leads), 0)).toBe(2);
      },
    );
  });

  it("gives admins all clients", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await seed(db, f);
        await as({ kind: "user", id: f.adminId });
        const rows = (
          await db.query("select * from lead_report() where client_id = any($1)", [[f.clientA, f.clientB]])
        ).rows;
        expect(rows.map((r) => r.client_id).sort()).toEqual([f.clientA, f.clientB].sort());
      },
    );
  });

  it("is not callable anonymously", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        await as({ kind: "anon" });
        expect((await expectDbError(db, "select * from lead_report()")).code).toBe("42501");
      },
    );
  });
});

describe("lead_stats", () => {
  it("only counts visible, non-test leads", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await db.query(
          "insert into leads (client_id, name, is_test) values ($1, 'Test', true), ($1, 'Echt', false)",
          [f.clientA],
        );
        await as({ kind: "user", id: f.userA });
        const rows = (await db.query("select * from lead_stats()")).rows;
        expect(rows.map((r) => r.client_id)).toEqual([f.clientA]);
        expect(rows[0].total).toBe("2");
        expect(rows[0].new_count).toBe("2");
      },
    );
  });
});

describe("hit_rate_limit", () => {
  it("allows up to the limit and is not callable by portal users", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const key = `test-${Math.random()}`;
        const results: boolean[] = [];
        for (let i = 0; i < 4; i++) {
          results.push((await db.query("select hit_rate_limit($1, 3, 600) as ok", [key])).rows[0].ok);
        }
        expect(results).toEqual([true, true, true, false]);

        const f = await createFixture(db);
        await as({ kind: "user", id: f.userA });
        expect((await expectDbError(db, "select hit_rate_limit('x', 1, 60)")).code).toBe("42501");
      },
    );
  });
});
