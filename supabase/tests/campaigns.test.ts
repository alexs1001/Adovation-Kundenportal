import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createFixture, expectDbError, inRollback, pool, type Db, type Fixture } from "./db";

afterAll(async () => {
  await pool.end();
});

interface Ids {
  campaignA: string;
  campaignB: string;
  landingA: string;
  websiteA: string;
}

async function createCampaigns(db: Db, f: Fixture): Promise<Ids> {
  const ids = {
    campaignA: randomUUID(),
    campaignB: randomUUID(),
    landingA: randomUUID(),
    websiteA: randomUUID(),
  };
  await db.query(
    `insert into public.campaigns (id, client_id, name) values ($1, $3, 'Keller'), ($2, $4, 'Dach')`,
    [ids.campaignA, ids.campaignB, f.clientA, f.clientB],
  );
  const suffix = ids.landingA.slice(0, 8);
  await db.query(
    `insert into public.tracking_sites (id, client_id, site_id, kind, campaign_id) values
       ($1, $3, $4, 'landing_page', $5), ($2, $3, $6, 'website', null)`,
    [ids.landingA, ids.websiteA, f.clientA, `lp-${suffix}`, ids.campaignA, `web-${suffix}`],
  );
  return ids;
}

describe("campaigns", () => {
  it("are readable for the own client and writable for admins only", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        const c = await createCampaigns(db, f);

        await as({ kind: "anon" });
        expect((await expectDbError(db, "select * from campaigns")).code).toBe("42501");

        await as({ kind: "user", id: f.userA });
        expect((await db.query("select id from campaigns")).rows).toEqual([{ id: c.campaignA }]);
        expect(
          (await expectDbError(db, "insert into campaigns (client_id, name) values ($1, 'x')", [f.clientA]))
            .code,
        ).toBe("42501");
        expect((await db.query("update campaigns set name = 'x' returning id")).rows).toEqual([]);
        expect((await db.query("delete from campaigns returning id")).rows).toEqual([]);

        await as({ kind: "user", id: f.adminId });
        expect(
          (await db.query("update campaigns set ended_at = now() where id = $1 returning id", [c.campaignA]))
            .rows,
        ).toHaveLength(1);
      },
    );
  });

  it("keep sites, keys and leads within one client", async () => {
    await inRollback(
      async () => undefined,
      async (db) => {
        const f = await createFixture(db);
        const c = await createCampaigns(db, f);
        const fk = "23503";
        expect(
          (
            await expectDbError(db, "update public.tracking_sites set campaign_id = $1 where id = $2", [
              c.campaignB,
              c.landingA,
            ])
          ).code,
        ).toBe(fk);
        expect(
          (
            await expectDbError(db, "update public.leads set site_id = $1 where id = $2", [
              c.landingA,
              f.leadB,
            ])
          ).code,
        ).toBe(fk);
        // A landing page needs a campaign, a website has none.
        expect(
          (
            await expectDbError(db, "update public.tracking_sites set kind = 'website' where id = $1", [
              c.landingA,
            ])
          ).code,
        ).toBe("23514");
        expect(
          (await expectDbError(db, "delete from public.campaigns where id = $1", [c.campaignA])).code,
        ).toBe(fk);
      },
    );
  });

  it("keep leads and key when a landing page is deleted, and go with the client", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        const c = await createCampaigns(db, f);
        await db.query("update public.leads set site_id = $1 where id = $2", [c.landingA, f.leadA]);
        await db.query("update public.api_keys set site_id = $1 where id = $2", [c.landingA, f.keyA]);

        // Clients cannot move a lead to another site.
        await as({ kind: "user", id: f.userA });
        expect(
          (await expectDbError(db, "update leads set site_id = $1 where id = $2", [c.websiteA, f.leadA]))
            .code,
        ).toBe("42501");

        await as({ kind: "user", id: f.adminId });
        await db.query("delete from tracking_sites where id = $1", [c.landingA]);
        expect(
          (await db.query("select client_id, site_id from leads where id = $1", [f.leadA])).rows,
        ).toEqual([{ client_id: f.clientA, site_id: null }]);
        expect(
          (await db.query("select client_id, site_id from api_keys where id = $1", [f.keyA])).rows,
        ).toEqual([{ client_id: f.clientA, site_id: null }]);

        await db.query("delete from leads where client_id = $1", [f.clientA]);
        await db.query("update profiles set client_id = $1 where id = $2", [f.clientB, f.userA]);
        await db.query("delete from clients where id = $1", [f.clientA]);
        expect((await db.query("select id from campaigns where id = $1", [c.campaignA])).rows).toEqual([]);
      },
    );
  });
});

describe("figures per site", () => {
  it("counts several sites together and never mixes in others", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        const c = await createCampaigns(db, f);
        const view = (site: string, visitor: string, path: string) =>
          db.query(
            `insert into public.page_events (site_id, created_at, event, path, device, visitor_hash)
             values ($1, '2026-12-01T10:00:00Z', 'page_view', $2, 'mobile', $3)`,
            [site, path, visitor.padEnd(32, "0")],
          );
        await view(c.landingA, "v1", "/");
        await view(c.websiteA, "v2", "/");
        await view(c.websiteA, "v2", "/kontakt");
        await view(c.websiteA, "v2", "/kontakt");
        await view(c.websiteA, "v3", "/");

        await as({ kind: "user", id: f.adminId });
        const visits = async (sites: string[] | null) =>
          (
            await db.query(
              "select coalesce(sum(visits), 0)::int as n from page_performance($1, '2026-11-30', '2026-12-03', null, $2)",
              [f.clientA, sites],
            )
          ).rows[0].n;
        expect(await visits([c.landingA])).toBe(1);
        expect(await visits([c.websiteA])).toBe(2);
        expect(await visits([c.landingA, c.websiteA])).toBe(3);
        expect(await visits([])).toBe(0);
        expect(
          (
            await db.query(
              "select sum(visits)::int as n from page_funnel_steps($1, '2026-11-30', '2026-12-03', null, $2)",
              [f.clientA, [c.landingA]],
            )
          ).rows[0].n,
        ).toBe(1);

        const pages =
          "select path, visitors::int, views::int from site_pages($1, '2026-11-30', '2026-12-03')";
        expect((await db.query(pages, [[c.websiteA]])).rows).toEqual([
          { path: "/", visitors: 2, views: 2 },
          { path: "/kontakt", visitors: 1, views: 2 },
        ]);
        await as({ kind: "user", id: f.userB });
        expect((await db.query(pages, [[c.websiteA]])).rows).toEqual([]);
      },
    );
  });

  it("sums up leads per site without tests and spam", async () => {
    await inRollback(
      async () => undefined,
      async (db, as) => {
        const f = await createFixture(db);
        const c = await createCampaigns(db, f);
        await db.query(
          `insert into public.leads (client_id, phone, site_id, status, deal_value, is_test) values
             ($1, '1', $2, 'new', null, false), ($1, '2', $2, 'won', 1500, false), ($1, '3', $2, 'lost', null, false),
             ($1, '4', $2, 'invalid', null, false), ($1, '5', $2, 'new', null, true), ($1, '6', $3, 'contacted', null, false)`,
          [f.clientA, c.landingA, c.websiteA],
        );
        const sql = `select site_id, leads::int, contacted::int, won::int, won_value::int
          from site_lead_summary($1, now() - interval '1 day', now() + interval '1 day') order by leads desc`;
        await as({ kind: "user", id: f.userA });
        expect((await db.query(sql, [f.clientA])).rows).toEqual([
          { site_id: c.landingA, leads: 3, contacted: 2, won: 1, won_value: 1500 },
          { site_id: c.websiteA, leads: 1, contacted: 1, won: 0, won_value: 0 },
        ]);
        await as({ kind: "user", id: f.userB });
        expect((await db.query(sql, [f.clientA])).rows).toEqual([]);
      },
    );
  });
});
