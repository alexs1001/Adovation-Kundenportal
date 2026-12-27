import { afterAll, describe, expect, it } from "vitest";
import { createFixture, expectDbError, inRollback, pool, type Db } from "./db";

afterAll(async () => {
  await pool.end();
});

const send = async (db: Db, clientIds: string[] | null) =>
  (
    await db.query(
      "select send_message('Betriebsurlaub', 'Wir sind ab Montag zurück.', null, null, $1) as id",
      [clientIds],
    )
  ).rows[0].id as string;
const titles = async (db: Db, id: string) =>
  (await db.query("select title from messages where id = $1", [id])).rows.map((r) => r.title);

describe("messages", () => {
  it("reach only the chosen clients until they are withdrawn", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.adminId });
        const id = await send(db, [f.clientA]);

        await as({ kind: "user", id: f.userA });
        expect(await titles(db, id)).toEqual(["Betriebsurlaub"]);
        await as({ kind: "user", id: f.userB });
        expect(await titles(db, id)).toEqual([]);
        expect((await db.query("select * from message_recipients where message_id = $1", [id])).rows).toEqual(
          [],
        );
        await as({ kind: "anon" });
        expect((await expectDbError(db, "select * from messages")).code).toBe("42501");

        await as({ kind: "user", id: f.adminId });
        await db.query("update messages set withdrawn_at = now() where id = $1", [id]);
        await as({ kind: "user", id: f.userA });
        expect(await titles(db, id)).toEqual([]);
      },
    );
  });

  it("go to all active clients by default and never to nobody", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await db.query("update public.clients set active = false where id = $1", [f.clientB]);
        await as({ kind: "user", id: f.adminId });
        const id = await send(db, null);
        const recipients = (
          await db.query("select client_id from message_recipients where message_id = $1", [id])
        ).rows.map((r) => r.client_id);
        expect(recipients).toContain(f.clientA);
        expect(recipients).not.toContain(f.clientB);
        expect((await expectDbError(db, "select send_message('x', 'y', null, null, '{}')")).code).toBe(
          "22023",
        );
        expect(
          (await expectDbError(db, "select send_message('x', 'y', 'Los', 'http://a.de', null)")).code,
        ).toBe("23514");
      },
    );
  });

  it("can only be sent, changed and confirmed by those who may", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.adminId });
        const id = await send(db, [f.clientA]);
        const confirm = "insert into message_reads (message_id, user_id) values ($1, $2)";

        await as({ kind: "user", id: f.userA });
        expect((await expectDbError(db, "select send_message('x', 'y')")).code).toBe("42501");
        expect((await db.query("update messages set title = 'x' returning id")).rows).toEqual([]);
        expect((await expectDbError(db, confirm, [id, f.userB])).code).toBe("42501");
        await db.query(confirm, [id, f.userA]);
        expect((await db.query("select user_id from message_reads")).rows).toEqual([{ user_id: f.userA }]);

        // Not a recipient: cannot confirm, does not see who has read it.
        await as({ kind: "user", id: f.userB });
        expect((await expectDbError(db, confirm, [id, f.userB])).code).toBe("42501");
        expect((await db.query("select * from message_reads")).rows).toEqual([]);

        await as({ kind: "user", id: f.adminId });
        expect(
          (await db.query("select user_id from message_reads where message_id = $1", [id])).rows,
        ).toEqual([{ user_id: f.userA }]);
      },
    );
  });
});
