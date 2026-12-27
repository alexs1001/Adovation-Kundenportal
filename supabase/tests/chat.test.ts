import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createFixture, expectDbError, inRollback, pool, type Actor, type Db, type Fixture } from "./db";

afterAll(async () => {
  await pool.end();
});

/** Fixture plus the default channel of both clients, which come with the clients. */
async function chatTest(
  fn: (t: {
    db: Db;
    f: Fixture;
    channelA: string;
    channelB: string;
    by: (id: string) => Promise<void>;
    system: () => Promise<void>;
  }) => Promise<void>,
) {
  await inRollback(
    async () => undefined,
    async (db, as) => {
      const f = await createFixture(db);
      await db.query("update public.profiles set full_name = 'Alex' where id = $1", [f.adminId]);
      const { rows } = await db.query(
        "select id, client_id from public.chat_channels where is_default and client_id in ($1, $2)",
        [f.clientA, f.clientB],
      );
      const of = (client: string) => rows.find((r) => r.client_id === client)!.id as string;
      const by = (id: string) => as({ kind: "user", id } satisfies Actor);
      const system = async () => {
        await db.query("reset role");
      };
      await fn({ db, f, channelA: of(f.clientA), channelB: of(f.clientB), by, system });
    },
  );
}

const SEND = "select chat_send($1, $2, $3) as sent";
async function send(db: Db, channel: string, body: string, id = randomUUID()) {
  await db.query(SEND, [id, channel, body]);
  return id;
}
const bodies = async (db: Db) =>
  (await db.query("select body from chat_messages order by created_at")).rows.map((r) => r.body);
const overview = async (db: Db, channel: string) =>
  (await db.query("select * from chat_overview() where channel_id = $1", [channel])).rows[0];

describe("chat access", () => {
  it("keeps clients apart, the team sees everything", async () => {
    await chatTest(async ({ db, f, channelA, channelB, by }) => {
      await by(f.userA);
      const inA = await send(db, channelA, "Hallo von A");
      await by(f.userB);
      await send(db, channelB, "Hallo von B");

      // B finds nothing of A, neither messages nor channels, reactions or read marks.
      expect(await bodies(db)).toEqual(["Hallo von B"]);
      expect((await db.query("select id from chat_channels")).rows).toEqual([{ id: channelB }]);
      expect((await db.query("select channel_id from chat_overview()")).rows).toEqual([
        { channel_id: channelB },
      ]);
      expect((await db.query("select * from chat_reads where channel_id = $1", [channelA])).rows).toEqual([]);

      for (const [sql, params] of [
        [SEND, [randomUUID(), channelA, "x"]],
        ["select chat_react($1, '👍')", [inA]],
        ["select chat_edit($1, 'x')", [inA]],
        ["select chat_delete($1)", [inA]],
        ["select chat_mark_read($1, now())", [channelA]],
      ] as const) {
        expect((await expectDbError(db, sql, [...params])).code).toBe("42501");
      }

      await by(f.adminId);
      expect(await bodies(db)).toEqual(expect.arrayContaining(["Hallo von A", "Hallo von B"]));
    });
  });

  it("is closed for visitors and accounts without a profile", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await as({ kind: "anon" });
        for (const table of ["chat_channels", "chat_messages", "chat_reactions", "chat_reads"]) {
          expect((await expectDbError(db, `select * from ${table}`)).code).toBe("42501");
        }
        expect((await expectDbError(db, "select * from chat_overview()")).code).toBe("42501");
        await as({ kind: "user", id: f.userNoProfile });
        expect((await db.query("select * from chat_channels")).rows).toEqual([]);
      },
    );
  });

  it("only lets the functions write, under the real name and side", async () => {
    await chatTest(async ({ db, f, channelA, by }) => {
      await by(f.userA);
      const id = await send(db, channelA, "Hallo");
      const forged = `insert into chat_messages (id, channel_id, client_id, author_name, author_side, body, created_at)
        values (gen_random_uuid(), $1, $2, 'Alex', 'team', 'x', now())`;
      expect((await expectDbError(db, forged, [channelA, f.clientA])).code).toBe("42501");
      expect(
        (await expectDbError(db, "update chat_messages set author_side = 'team' where id = $1", [id])).code,
      ).toBe("42501");
      expect((await expectDbError(db, "delete from chat_reads")).code).toBe("42501");
      expect((await expectDbError(db, "select * from chat_claim_notifications($1)", [id])).code).toBe(
        "42501",
      );
      expect((await expectDbError(db, "select * from chat_touch_channel($1)", [channelA])).code).toBe(
        "42501",
      );
      await by(f.adminId);
      await send(db, channelA, "Antwort");
      expect(
        (
          await db.query(
            "select author_name, author_side from chat_messages where channel_id = $1 order by created_at",
            [channelA],
          )
        ).rows,
      ).toEqual([
        { author_name: "RLS Kunde A", author_side: "client" },
        { author_name: "Alex", author_side: "team" },
      ]);
    });
  });

  it("leaves channels to the team; archived ones can only be read", async () => {
    await chatTest(async ({ db, f, channelA, by }) => {
      const create = "insert into chat_channels (client_id, name) values ($1, $2) returning id";
      await by(f.userA);
      expect((await expectDbError(db, create, [f.clientA, "Eigener"])).code).toBe("42501");
      expect((await db.query("update chat_channels set name = 'x' returning id")).rows).toEqual([]);

      await by(f.adminId);
      const id = (await db.query(create, [f.clientA, "Rechnungen"])).rows[0].id;
      expect((await expectDbError(db, create, [f.clientA, "rechnungen"])).code).toBe("23505");
      expect(
        (await expectDbError(db, "update chat_channels set archived_at = now() where id = $1", [channelA]))
          .code,
      ).toBe("23514");
      await by(f.userA);
      await send(db, id, "Passt");
      await by(f.adminId);
      await db.query("update chat_channels set archived_at = now() where id = $1", [id]);
      await by(f.userA);
      expect((await expectDbError(db, SEND, [randomUUID(), id, "x"])).code).toBe("55000");
      expect(await bodies(db)).toEqual(["Passt"]);
    });
  });
});

describe("chat messages", () => {
  it("arrive once, however often they are sent", async () => {
    await chatTest(async ({ db, f, channelA, by }) => {
      await by(f.userA);
      const id = randomUUID();
      expect((await db.query(SEND, [id, channelA, "Einmal"])).rows[0].sent).toBe(true);
      expect((await db.query(SEND, [id, channelA, "Einmal"])).rows[0].sent).toBe(false);
      expect(await bodies(db)).toEqual(["Einmal"]);
      // Somebody else cannot take over the id.
      await by(f.adminId);
      expect((await expectDbError(db, SEND, [id, channelA, "x"])).code).toBe("23505");
      expect((await expectDbError(db, SEND, [randomUUID(), channelA, " \n "])).code).toBe("23514");
    });
  });

  it("can be changed and deleted by their author, deleted by the team as well", async () => {
    await chatTest(async ({ db, f, channelA, by }) => {
      const key = randomUUID();
      const id = randomUUID();
      await by(f.adminId);
      const fromTeam = await send(db, channelA, "Vom Team");
      await by(f.userA);
      await db.query("select chat_send($1, $2, '', null, $3, 'Plan.pdf', 'application/pdf', 10)", [
        id,
        channelA,
        key,
      ]);
      await db.query("select chat_edit($1, 'Der Plan')", [id]);
      expect(
        (await db.query("select body, edited_at from chat_messages where id = $1", [id])).rows[0],
      ).toEqual({ body: "Der Plan", edited_at: expect.any(Date) });
      expect((await expectDbError(db, "select chat_delete($1)", [fromTeam])).code).toBe("42501");

      await by(f.adminId);
      expect((await expectDbError(db, "select chat_edit($1, 'x')", [id])).code).toBe("42501");
      expect((await db.query("select chat_delete($1) as key", [id])).rows[0].key).toBe(key);
      expect(
        (await db.query("select body, file_key, file_name from chat_messages where id = $1", [id])).rows[0],
      ).toEqual({ body: "", file_key: null, file_name: null });
      expect((await expectDbError(db, "select chat_react($1, '👍')", [id])).code).toBe("42501");
    });
  });

  it("only accept known files, replies in the same channel and a sane pace", async () => {
    await chatTest(async ({ db, f, channelA, channelB, by }) => {
      await by(f.adminId);
      const inB = await send(db, channelB, "B");
      const withFile = "select chat_send($1, $2, '', null, gen_random_uuid(), 'a.html', 'text/html', 10)";
      expect((await expectDbError(db, withFile, [randomUUID(), channelA])).code).toBe("23514");
      expect(
        (await expectDbError(db, "select chat_send($1, $2, 'x', $3)", [randomUUID(), channelA, inB])).code,
      ).toBe("22023");
      for (let i = 0; i < 29; i++) await send(db, channelA, `Nr. ${i}`);
      expect((await expectDbError(db, SEND, [randomUUID(), channelA, "zu viel"])).code).toBe("54000");
    });
  });

  it("count the version up with every change, reactions included", async () => {
    await chatTest(async ({ db, f, channelA, by }) => {
      await by(f.userA);
      const version = async () => Number((await overview(db, channelA)).version);
      const before = await version();
      const id = await send(db, channelA, "Hallo");
      await db.query("select chat_react($1, '👍')", [id]);
      expect((await db.query("select user_id, emoji from chat_reactions")).rows).toEqual([
        { user_id: f.userA, emoji: "👍" },
      ]);
      await db.query("select chat_react($1, '👍')", [id]);
      expect((await db.query("select * from chat_reactions")).rows).toEqual([]);
      expect((await expectDbError(db, "select chat_react($1, 'x')", [id])).code).toBe("23514");
      expect(await version()).toBe(before + 3);
    });
  });
});

describe("chat unread and mails", () => {
  it("counts what others wrote until it is read, and tells the other side", async () => {
    await chatTest(async ({ db, f, channelA, by }) => {
      await by(f.adminId);
      await send(db, channelA, "Eins");
      await send(db, channelA, "Zwei");
      expect(await overview(db, channelA)).toMatchObject({
        unread: "0",
        last_body: "Zwei",
        other_read_at: null,
      });

      await by(f.userA);
      expect((await overview(db, channelA)).unread).toBe("2");
      await db.query(
        "select chat_mark_read($1, (select max(created_at) from chat_messages where channel_id = $1))",
        [channelA],
      );
      expect((await overview(db, channelA)).unread).toBe("0");
      // Reading an old message later does not bring anything back.
      await db.query("select chat_mark_read($1, now() - interval '1 year')", [channelA]);
      expect((await overview(db, channelA)).unread).toBe("0");

      await by(f.adminId);
      expect((await overview(db, channelA)).other_read_at).toBeInstanceOf(Date);
    });
  });

  it("mails the other side once until they have read again", async () => {
    await chatTest(async ({ db, f, channelA, by, system }) => {
      const claim = async (id: string) => {
        await system();
        const { rows } = await db.query("select user_id from public.chat_claim_notifications($1)", [id]);
        return rows.map((r) => r.user_id);
      };
      await by(f.adminId);
      const first = await send(db, channelA, "Eins");
      const second = await send(db, channelA, "Zwei");
      // Only users of this client, not of others.
      expect(await claim(first)).toEqual([f.userA]);
      expect(await claim(second)).toEqual([]);

      await by(f.userA);
      const answer = await send(db, channelA, "Antwort");
      expect(await claim(answer)).toContain(f.adminId);
      // Answering counts as reading, so the next message is worth a mail again.
      await by(f.adminId);
      expect(await claim(await send(db, channelA, "Drei"))).toEqual([f.userA]);

      await by(f.userA);
      await db.query("select chat_mark_read($1, clock_timestamp())", [channelA]);
      expect(await claim(second)).toEqual([]);
    });
  });
});

describe("chat clean-up", () => {
  it("goes with the client and outlives a removed login", async () => {
    await chatTest(async ({ db, f, channelA, by, system }) => {
      await by(f.userA);
      await send(db, channelA, "Hallo");
      await system();
      await db.query("delete from auth.users where id = $1", [f.userA]);
      const left = "select author_id, author_name from public.chat_messages where channel_id = $1";
      expect((await db.query(left, [channelA])).rows).toEqual([
        { author_id: null, author_name: "RLS Kunde A" },
      ]);
      await db.query("delete from public.leads where client_id = $1", [f.clientA]);
      await db.query("delete from public.clients where id = $1", [f.clientA]);
      expect((await db.query(left, [channelA])).rows).toEqual([]);
    });
  });
});
