import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createFixture, expectDbError, inRollback, pool, type Db, type Fixture } from "./db";

afterAll(async () => {
  await pool.end();
});

interface Sites {
  siteA: string;
  siteB: string;
}

async function createSites(db: Db, f: Fixture): Promise<Sites> {
  const s = { siteA: randomUUID(), siteB: randomUUID() };
  const suffix = s.siteA.slice(0, 8);
  await db.query(
    `insert into public.tracking_sites (id, client_id, site_id, label, domains) values
       ($1, $3, $5, 'Seite A', '{www.a.example}'), ($2, $4, $6, 'Seite B', '{b.example}')`,
    [s.siteA, s.siteB, f.clientA, f.clientB, `site-a-${suffix}`, `site-b-${suffix}`],
  );
  return s;
}

type Ev = [visitor: string, at: string, event: string, step: string | null, extra?: Record<string, string>];

async function insertEvents(db: Db, siteId: string, events: Ev[]) {
  for (const [visitor, at, event, step, extra = {}] of events) {
    await db.query(
      `insert into public.page_events (site_id, created_at, event, step, path, device, visitor_hash,
         utm_source, utm_content, referrer_host)
       values ($1, $2, $3, $4, '/', $5, $6, $7, $8, $9)`,
      [
        siteId,
        at,
        event,
        step,
        extra.device ?? "mobile",
        visitor.padEnd(32, "0"),
        extra.utm_source ?? null,
        extra.utm_content ?? null,
        extra.referrer_host ?? null,
      ],
    );
  }
}

describe("tracking tables and RLS", () => {
  it("copies client_id from the site, whatever the insert says", async () => {
    await inRollback(
      async () => undefined,
      async (db) => {
        const f = await createFixture(db);
        const s = await createSites(db, f);
        const [row] = (
          await db.query(
            `insert into public.page_events (site_id, client_id, event, device, visitor_hash)
             values ($1, $2, 'page_view', 'desktop', repeat('a', 32)) returning client_id`,
            [s.siteA, f.clientB],
          )
        ).rows;
        expect(row.client_id).toBe(f.clientA);
      },
    );
  });

  it("lets clients read only their own sites and events, and write nothing", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        const s = await createSites(db, f);
        await insertEvents(db, s.siteA, [["a1", "2026-12-01T10:00:00Z", "page_view", "/"]]);
        await insertEvents(db, s.siteB, [["b1", "2026-12-01T10:00:00Z", "page_view", "/"]]);

        await as({ kind: "user", id: f.userA });
        expect(
          (
            await db.query("select id from tracking_sites where client_id in ($1, $2)", [
              f.clientA,
              f.clientB,
            ])
          ).rows.map((r) => r.id),
        ).toEqual([s.siteA]);
        expect((await db.query("select site_id from page_events")).rows.map((r) => r.site_id)).toEqual([
          s.siteA,
        ]);
        expect(
          (
            await expectDbError(
              db,
              `insert into page_events (site_id, event, device, visitor_hash) values ($1, 'page_view', 'mobile', repeat('x', 32))`,
              [s.siteA],
            )
          ).code,
        ).toBe("42501");
        expect(
          (
            await expectDbError(
              db,
              `insert into tracking_sites (client_id, site_id) values ($1, 'eigene-seite')`,
              [f.clientA],
            )
          ).code,
        ).toBe("42501");
        await db.query("update tracking_sites set domains = '{evil.example}' where id = $1", [s.siteA]);
        await db.query("delete from page_events where client_id in ($1, $2)", [f.clientA, f.clientB]);
        await expectDbError(db, "select * from tracking_salts");
        expect((await expectDbError(db, "select tracking_daily_salt()")).code).toBe("42501");

        await db.query("reset role");
        expect(
          (await db.query("select domains from tracking_sites where id = $1", [s.siteA])).rows[0].domains,
        ).toEqual(["www.a.example"]);
        expect(
          (
            await db.query("select count(*)::int as n from page_events where client_id in ($1, $2)", [
              f.clientA,
              f.clientB,
            ])
          ).rows[0].n,
        ).toBe(2);
      },
    );
  });

  it("gives anon nothing and lets admins manage sites", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        await createSites(db, f);
        await as({ kind: "anon" });
        expect((await expectDbError(db, "select * from tracking_sites")).code).toBe("42501");
        expect((await expectDbError(db, "select * from page_events")).code).toBe("42501");

        await as({ kind: "user", id: f.adminId });
        expect(
          (
            await db.query("select id from tracking_sites where client_id in ($1, $2)", [
              f.clientA,
              f.clientB,
            ])
          ).rows,
        ).toHaveLength(2);
        await db.query(
          `insert into tracking_sites (client_id, site_id, domains) values ($1, 'neu-seite-1', '{c.example}')`,
          [f.clientA],
        );
        await db.query("delete from tracking_sites where site_id = 'neu-seite-1'");
      },
    );
  });
});

describe("tracking_daily_salt", () => {
  it("is stable within a day and destroys older salts", async () => {
    await inRollback(
      async (db) => {
        await db.query("insert into public.tracking_salts (day, salt) values ('2020-01-01', 'old')");
      },
      async (db) => {
        await db.query("set local role service_role");
        const a = (await db.query("select tracking_daily_salt() as s")).rows[0].s as string;
        const b = (await db.query("select tracking_daily_salt() as s")).rows[0].s as string;
        await db.query("reset role");
        expect(a).toHaveLength(64);
        expect(b).toBe(a);
        expect((await db.query("select day::text from tracking_salts")).rows.map((r) => r.day)).not.toContain(
          "2020-01-01",
        );
      },
    );
  });
});

describe("page_performance", () => {
  it("counts each visitor once per day at the furthest stage, with first-touch source", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        const s = await createSites(db, f);
        // Berlin day 2026-12-01 (UTC+1).
        await insertEvents(db, s.siteA, [
          // v1: full funnel, came from Google ads, variant b
          ["v1", "2026-12-01T09:00:00Z", "page_view", "/", { utm_source: "google", utm_content: "b" }],
          [
            "v1",
            "2026-12-01T09:00:01Z",
            "step_view",
            "Landingpage",
            { utm_source: "google", utm_content: "b" },
          ],
          ["v1", "2026-12-01T09:01:00Z", "step_view", "Demo-Anfrage"],
          ["v1", "2026-12-01T09:02:00Z", "form_submit", "Demo-Anfrage"],
          ["v1", "2026-12-01T09:02:30Z", "step_view", "Termin buchen"],
          ["v1", "2026-12-01T09:05:00Z", "booking", "Termin buchen"],
          // v2: opened the form only, referrer bing, desktop
          ["v2", "2026-12-01T12:00:00Z", "page_view", "/", { referrer_host: "bing.com", device: "desktop" }],
          ["v2", "2026-12-01T12:01:00Z", "step_view", "Assessment-Anfrage", { device: "desktop" }],
          // v3: bounced
          ["v3", "2026-12-01T22:59:00Z", "page_view", "/"],
          // v1 again after Berlin midnight: a new visit on 2026-12-02 (salt would differ in reality too)
          ["v1", "2026-12-01T23:30:00Z", "page_view", "/"],
          // outside the range
          ["v4", "2026-11-30T22:59:59Z", "page_view", "/"],
        ]);
        await insertEvents(db, s.siteB, [["b1", "2026-12-01T10:00:00Z", "booking", null]]);

        const call = `select day::text, source, device, variant, visits::int, form_views::int, form_submits::int,
                        booking_views::int, bookings::int
                      from page_performance($1, '2026-11-30T23:00:00Z', '2026-12-02T23:00:00Z') order by day, source nulls first`;

        await as({ kind: "user", id: f.userA });
        const rows = (await db.query(call, [f.clientA])).rows;
        expect(rows).toEqual([
          {
            day: "2026-12-01",
            source: null,
            device: "mobile",
            variant: null,
            visits: 1,
            form_views: 0,
            form_submits: 0,
            booking_views: 0,
            bookings: 0,
          },
          {
            day: "2026-12-01",
            source: "bing.com",
            device: "desktop",
            variant: null,
            visits: 1,
            form_views: 1,
            form_submits: 0,
            booking_views: 0,
            bookings: 0,
          },
          {
            day: "2026-12-01",
            source: "google",
            device: "mobile",
            variant: "b",
            visits: 1,
            form_views: 1,
            form_submits: 1,
            booking_views: 1,
            bookings: 1,
          },
          {
            day: "2026-12-02",
            source: null,
            device: "mobile",
            variant: null,
            visits: 1,
            form_views: 0,
            form_submits: 0,
            booking_views: 0,
            bookings: 0,
          },
        ]);

        // Another client's numbers stay invisible, even when asked for directly.
        expect((await db.query(call, [f.clientB])).rows).toEqual([]);

        // Filter by site.
        expect(
          (
            await db.query(
              "select count(*)::int as n from page_performance($1, '2026-11-01', '2027-01-01', $2)",
              [f.clientA, s.siteB],
            )
          ).rows[0].n,
        ).toBe(0);
      },
    );
  });

  it("classifies steps into funnel stages", async () => {
    await inRollback(
      async () => undefined,
      async (db) => {
        const cases: [string, string | null, string | null, number][] = [
          ["page_view", "/", "/", 0],
          ["step_view", "Landingpage", "/", 0],
          ["step_view", "Demo-Anfrage", "/demo-anfrage", 1],
          ["step_view", "Assessment-Anfrage", null, 1],
          ["page_view", null, "/demo-anfrage", 1],
          ["form_submit", null, "/", 2],
          ["step_view", "Termin buchen", null, 3],
          ["page_view", "/termin-buchen", "/termin-buchen", 3],
          ["page_view", "/termin-gebucht", "/termin-gebucht", 4],
          ["booking", null, null, 4],
        ];
        for (const [event, step, path, stage] of cases) {
          const { rows } = await db.query("select page_stage($1, $2, $3) as s", [event, step, path]);
          expect([event, step, path, rows[0].s]).toEqual([event, step, path, stage]);
        }
      },
    );
  });
});
