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
