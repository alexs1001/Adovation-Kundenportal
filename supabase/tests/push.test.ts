import { afterAll, describe, expect, it } from "vitest";
import { createFixture, expectDbError, inRollback, pool, type Db } from "./db";

afterAll(async () => {
  await pool.end();
});

const KEY = "k".repeat(87);
const AUTH = "a".repeat(22);
const save = "select public.save_push_subscription($1, $2, $3, $4) as id";

async function saveDevice(db: Db, endpoint: string, device = "iPhone"): Promise<string> {
  return (await db.query(save, [`https://web.push.apple.com/${endpoint}`, KEY, AUTH, device])).rows[0].id;
}

const ownIds = async (db: Db) =>
  (await db.query("select id from public.push_subscriptions")).rows.map((r) => r.id as string);

describe("push_subscriptions", () => {
  it("lets users see and remove only their own devices, admins included", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.userA });
        const a = await saveDevice(db, "a");
        await as({ kind: "user", id: f.userB });
        const b = await saveDevice(db, "b");
        expect(await ownIds(db)).toEqual([b]);
        expect((await db.query("delete from public.push_subscriptions where id = $1", [a])).rowCount).toBe(0);

        await as({ kind: "user", id: f.adminId });
        expect(await ownIds(db)).toEqual([]);

        await as({ kind: "user", id: f.userA });
        expect(await ownIds(db)).toEqual([a]);
        expect((await db.query("delete from public.push_subscriptions where id = $1", [a])).rowCount).toBe(1);
      },
    );
  });

  it("allows writing only through save_push_subscription", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.userA });
        await saveDevice(db, "a");
        const insert = await expectDbError(
          db,
          `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
           values ($1, 'https://web.push.apple.com/x', $2, $3)`,
          [f.userB, KEY, AUTH],
        );
        expect(insert.code).toBe("42501");
        const update = await expectDbError(db, "update public.push_subscriptions set user_id = $1", [
          f.userB,
        ]);
        expect(update.code).toBe("42501");
      },
    );
  });

  it("rejects anonymous callers and logins without a profile", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        const params = ["https://web.push.apple.com/x", KEY, AUTH, "iPhone"];
        await as({ kind: "anon" });
        expect((await expectDbError(db, save, params)).code).toBe("42501");
        expect((await expectDbError(db, "select * from public.push_subscriptions")).code).toBe("42501");
        await as({ kind: "user", id: f.userNoProfile });
        expect((await expectDbError(db, save, params)).code).toBe("42501");
      },
    );
  });

  it("moves a device to the login that used it last", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.userA });
        await saveDevice(db, "shared");
        await as({ kind: "user", id: f.userB });
        const id = await saveDevice(db, "shared");
        expect(await ownIds(db)).toEqual([id]);
        await as({ kind: "user", id: f.userA });
        expect(await ownIds(db)).toEqual([]);
      },
    );
  });

  it("keeps at most 10 devices per user, always including the new one", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.userA });
        let last = "";
        for (let i = 0; i < 12; i++) last = await saveDevice(db, `d${i}`);
        const ids = await ownIds(db);
        expect(ids).toHaveLength(10);
        expect(ids).toContain(last);
      },
    );
  });

  it("forgets the devices when the login is removed", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "user", id: f.userA });
        const id = await saveDevice(db, "a");
        await db.query("reset role");
        await db.query("delete from auth.users where id = $1", [f.userA]);
        expect(await ownIds(db)).not.toContain(id);
      },
    );
  });
});
