import { afterAll, describe, expect, it } from "vitest";
import { createFixture, expectDbError, inRollback, pool, type Actor, type Db, type Fixture } from "./db";

afterAll(async () => {
  await pool.end();
});

const TODAY = "(now() at time zone 'Europe/Berlin')::date";

const run = (fn: (db: Db, f: Fixture, as: (actor: Actor) => Promise<void>) => Promise<void>) =>
  inRollback(
    async () => undefined,
    async (db, as) => {
      const f = await createFixture(db);
      await as({ kind: "user", id: f.userA });
      await fn(db, f, as);
    },
  );

/** Follow-up of a lead: days from today and note. */
async function followUp(db: Db, lead: string) {
  const { rows } = await db.query(
    `select follow_up_on - ${TODAY} as days, follow_up_note as note from leads where id = $1`,
    [lead],
  );
  return rows[0];
}

const events = async (db: Db, lead: string) =>
  (await db.query("select note, actor from lead_events where lead_id = $1 and type = 'follow_up'", [lead]))
    .rows;

describe("set_lead_follow_up", () => {
  it("lets a client set a follow-up on an own lead and writes history in their name", () =>
    run(async (db, f) => {
      await db.query(`select set_lead_follow_up($1, ${TODAY} + 3, '  Rückruf  ')`, [f.leadA]);
      expect(await followUp(db, f.leadA)).toEqual({ days: 3, note: "Rückruf" });
      const [event, ...rest] = await events(db, f.leadA);
      expect(rest).toEqual([]);
      expect(event.actor).toBe(f.userA);
      expect(event.note).toMatch(/^Wiedervorlage am \d{2}\.\d{2}\.\d{4}: Rückruf$/);

      // Saving the same again adds nothing to the history.
      await db.query(`select set_lead_follow_up($1, ${TODAY} + 3, 'Rückruf')`, [f.leadA]);
      expect(await events(db, f.leadA)).toHaveLength(1);
    }));

  it("records whether a follow-up was done or removed early", () =>
    run(async (db, f) => {
      await db.query(`select set_lead_follow_up($1, ${TODAY})`, [f.leadA]);
      await db.query("select set_lead_follow_up($1)", [f.leadA]);
      await db.query(`select set_lead_follow_up($1, ${TODAY} + 1)`, [f.leadA]);
      await db.query("select set_lead_follow_up($1)", [f.leadA]);
      expect(await followUp(db, f.leadA)).toEqual({ days: null, note: null });
      const notes = (await events(db, f.leadA)).map((e) => e.note);
      expect(notes).toContain("Wiedervorlage erledigt");
      expect(notes).toContain("Wiedervorlage entfernt");
    }));

  it("refuses other clients' leads, past dates, closed leads and anonymous callers", () =>
    run(async (db, f, as) => {
      const call = (lead: string, on: string) =>
        expectDbError(db, `select set_lead_follow_up($1, ${on})`, [lead]);
      expect((await call(f.leadB, `${TODAY} + 1`)).code).toBe("P0002");
      expect((await call(f.leadA, `${TODAY} - 1`)).code).toBe("22023");
      await db.query("select set_lead_status($1, 'lost')", [f.leadA]);
      expect((await call(f.leadA, `${TODAY} + 1`)).code).toBe("22023");
      await as({ kind: "anon" });
      expect((await call(f.leadA, `${TODAY} + 1`)).code).toBe("42501");
    }));

  it("lets admins set follow-ups for every client", () =>
    run(async (db, f, as) => {
      await as({ kind: "user", id: f.adminId });
      await db.query(`select set_lead_follow_up($1, ${TODAY} + 1)`, [f.leadB]);
      expect(await followUp(db, f.leadB)).toEqual({ days: 1, note: null });
    }));
});

describe("follow-up rules on leads", () => {
  it("does not let users write follow_up events by hand", () =>
    run(async (db, f) => {
      const error = await expectDbError(
        db,
        "insert into lead_events (lead_id, type, note, actor) values ($1, 'follow_up', 'x', $2)",
        [f.leadA, f.userA],
      );
      expect(error.code).toBe("42501");
    }));

  it("still blocks clients from changing contact data along with a follow-up", () =>
    run(async (db, f) => {
      const error = await expectDbError(
        db,
        `update leads set follow_up_on = ${TODAY}, phone = '1' where id = $1`,
        [f.leadA],
      );
      expect(error.code).toBe("42501");
    }));

  it("settles a due follow-up on a status change and keeps a future one until the lead is closed", () =>
    run(async (db, f) => {
      await db.query(`select set_lead_follow_up($1, ${TODAY}, 'Anrufen')`, [f.leadA]);
      await db.query("select set_lead_status($1, 'contacted')", [f.leadA]);
      expect(await followUp(db, f.leadA)).toEqual({ days: null, note: null });

      await db.query(`select set_lead_follow_up($1, ${TODAY} + 5, 'Angebot')`, [f.leadA]);
      await db.query("select set_lead_status($1, 'appointment')", [f.leadA]);
      expect(await followUp(db, f.leadA)).toEqual({ days: 5, note: "Angebot" });
      await db.query("select set_lead_status($1, 'won', 100)", [f.leadA]);
      expect(await followUp(db, f.leadA)).toEqual({ days: null, note: null });
    }));
});
