import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/database.types";
import { parseFieldConfig } from "@/lib/field-config";
import { searchFilter } from "@/lib/leads/filters";
import { isOpenStatus } from "@/lib/leads/follow-up";
import { berlinToday } from "@/lib/tracking/range";
import { buildDemoData, DEMO_CLIENT_ID, DEMO_USER_ID } from "./data";
import { demoId, demoRoute, parseDemoState, serializeDemoState } from "./mode";
import { demoFetch } from "./rest";

const NOW = new Date("2026-12-26T18:00:00Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const data = buildDemoData(NOW.getTime());
const { leads, lead_events: events } = data.tables;
const db = createClient<Database>("https://demo.invalid", "demo", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: demoFetch(() => data) },
});

describe("demo data", () => {
  it("never lies in the future, at any time of the day", () => {
    for (const at of ["2026-12-26T18:00:00Z", "2026-03-29T00:10:00Z", "2027-01-01T05:00:00Z"]) {
      const now = Date.parse(at);
      const { tables, visits } = buildDemoData(now);
      const times = [
        ...tables.leads.flatMap((l) => [l.created_at, l.closed_at ?? l.created_at]),
        ...tables.lead_events.map((e) => e.created_at),
        ...tables.chat_messages.map((m) => m.created_at),
      ].map((t) => Date.parse(t));
      expect(Math.max(...times)).toBeLessThanOrEqual(now);
      expect(Math.max(...visits.map((v) => v.at))).toBeLessThanOrEqual(now);
    }
  });

  it("keeps every history in order and in line with the lead", () => {
    for (const lead of leads) {
      const changes = events.filter((e) => e.lead_id === lead.id && e.type === "status_change");
      let status = "new";
      let at = Date.parse(lead.created_at);
      for (const e of changes) {
        expect(e.from_status).toBe(status);
        expect(Date.parse(e.created_at)).toBeGreaterThanOrEqual(at);
        status = e.to_status!;
        at = Date.parse(e.created_at);
      }
      expect(status).toBe(lead.status);
      expect(lead.closed_at !== null).toBe(["won", "lost"].includes(lead.status));
    }
  });

  it("plans follow-ups for open leads only, overdue, due and later", () => {
    const planned = leads.filter((l) => l.follow_up_on);
    expect(planned.every((l) => isOpenStatus(l.status) && l.follow_up_note)).toBe(true);
    const today = berlinToday(NOW);
    expect(planned.some((l) => l.follow_up_on! < today)).toBe(true);
    expect(planned.some((l) => l.follow_up_on === today)).toBe(true);
    expect(planned.some((l) => l.follow_up_on! > today)).toBe(true);
    for (const l of planned)
      expect(events.filter((e) => e.lead_id === l.id && e.type === "follow_up")).toHaveLength(1);
  });

  it("only holds contact data nobody owns", () => {
    for (const l of leads) {
      if (l.phone) expect(l.phone).toMatch(/^(0171 39200\d\d|0176 040690\d\d|069 90009\d{3})$/);
      if (l.email) expect(l.email).toMatch(/@example\.com$/);
    }
  });

  it("fills every status and has a valid form configuration", () => {
    expect(new Set(leads.map((l) => l.status)).size).toBe(6);
    expect(parseFieldConfig(data.tables.clients[0]!.field_config)).toHaveLength(5);
  });
});

describe("demo database", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never uses the network", async () => {
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    const { data: rows, error } = await db.from("leads").select("id").limit(3);
    expect(error).toBeNull();
    expect(rows).toHaveLength(3);
    expect(network).not.toHaveBeenCalled();
  });

  it("refuses every write", async () => {
    const before = JSON.stringify(data.tables);
    const id = leads[0]!.id;
    const results = await Promise.all([
      db.from("leads").update({ status: "won" }).eq("id", id),
      db.from("leads").delete().eq("id", id),
      db.from("lead_events").insert({ lead_id: id, type: "note", note: "x", actor: DEMO_USER_ID }),
      db.from("message_reads").upsert({ message_id: demoId(7, 1), user_id: DEMO_USER_ID }),
      db.rpc("set_lead_status", { p_lead_id: id, p_status: "won" }),
      db.rpc("send_message", { p_title: "x", p_body: "x" }),
      db.rpc("chat_send", { p_id: id, p_channel_id: demoId(8, 1), p_body: "x" }),
      db.rpc("chat_mark_read", { p_channel_id: demoId(8, 1), p_until: ago(0) }),
      db.storage.from("files").upload("x", "x"),
    ]);
    for (const { error } of results) expect(error).not.toBeNull();
    expect(JSON.stringify(data.tables)).toBe(before);
  });

  it("filters, orders, pages and counts", async () => {
    const { data: rows, count } = await db
      .from("leads")
      .select("id, created_at, status", { count: "exact" })
      .eq("is_test", false)
      .not("status", "in", "(lost,invalid)")
      .gte("created_at", ago(60))
      .lt("created_at", ago(1))
      .order("created_at", { ascending: false })
      .range(2, 6);
    const expected = leads
      .filter(
        (l) => !["lost", "invalid"].includes(l.status) && l.created_at >= ago(60) && l.created_at < ago(1),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    expect(count).toBe(expected.length);
    expect(rows!.map((r) => r.id)).toEqual(expected.slice(2, 7).map((l) => l.id));

    const head = await db.from("leads").select("id", { count: "exact", head: true }).eq("status", "new");
    expect(head.count).toBe(3);
    const noValue = await db.from("leads").select("id").eq("status", "won").is("deal_value", null);
    expect(noValue.data).toHaveLength(1);
  });

  it("finds leads by name and by phone number without spaces", async () => {
    const lead = leads.find((l) => l.phone)!;
    for (const q of [lead.name!.split(" ")[1]!.toUpperCase(), lead.phone!.replace(/\s/g, "")]) {
      const { data: rows } = await db.from("leads").select("id").or(searchFilter(q));
      expect(rows!.map((r) => r.id)).toContain(lead.id);
      expect(rows!.length).toBeLessThan(leads.length / 4);
    }
  });

  it("embeds related rows like PostgREST", async () => {
    const { data: lead } = await db
      .from("leads")
      .select("*, clients(name), tracking_sites(label, kind, campaigns(name)), lead_events(created_at)")
      .eq("id", leads[0]!.id)
      .order("created_at", { ascending: false, referencedTable: "lead_events" })
      .limit(1, { referencedTable: "lead_events" })
      .maybeSingle();
    expect(lead?.clients?.name).toBe("Musterbau Abdichtung GmbH");
    expect(lead?.tracking_sites?.campaigns?.name).toBe("Kellerabdichtung Rhein-Main");
    expect(lead?.lead_events).toHaveLength(1);

    const { data: responses } = await db
      .from("lead_events")
      .select("lead_id, leads!inner(status)")
      .eq("from_status", "new")
      .eq("leads.status", "lost");
    expect(responses!.length).toBe(leads.filter((l) => l.status === "lost").length);
    expect(responses!.every((r) => r.leads.status === "lost")).toBe(true);
  });

  it("fills the chat, with the newest message unread", async () => {
    const { data: channels } = await db.rpc("chat_overview");
    expect(channels!.map((c) => [c.name, c.unread])).toEqual([
      ["Allgemein", 1],
      ["Kellerabdichtung", 0],
    ]);
    const { data: messages, error } = await db
      .from("chat_messages")
      .select("id, body, chat_reactions(user_id, emoji)")
      .eq("channel_id", channels![0]!.channel_id)
      .lt("created_at", ago(0))
      .order("created_at", { ascending: false })
      .limit(51);
    expect(error).toBeNull();
    expect(messages![0]!.body).toBe(channels![0]!.last_body);
    expect(messages!.flatMap((m) => m.chat_reactions)).toHaveLength(1);
  });

  it("says so when a query is not covered, instead of answering wrongly", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await db.from("leads").select("id").contains("fields", { problem: "x" })).error).not.toBeNull();
  });
});

describe("demo figures", () => {
  const range = { p_client_id: DEMO_CLIENT_ID, p_from: ago(30), p_to: NOW.toISOString() };

  it("agree with the leads", async () => {
    const [stats, report, monthly] = await Promise.all([
      db.rpc("lead_stats", { p_client_id: DEMO_CLIENT_ID }),
      db.rpc("lead_report", { p_client_id: DEMO_CLIENT_ID }),
      db.rpc("lead_monthly", { p_client_id: DEMO_CLIENT_ID, p_months: 12 }),
    ]);
    const valid = leads.filter((l) => l.status !== "invalid").length;
    expect(stats.data![0]).toMatchObject({ total: valid, new_count: 3 });
    expect(report.data![0]).toMatchObject({ total: valid, won: stats.data![0]!.won });
    expect(monthly.data).toHaveLength(12);
    expect(monthly.data!.at(-1)).toMatchObject({ month: "2026-12-01", leads: stats.data![0]!.this_month });
  });

  it("count one sent form per lead of a page", async () => {
    const [sites, siteLeads] = await Promise.all([
      db.rpc("page_site_summary", range),
      db.rpc("site_lead_summary", range),
    ]);
    for (const row of siteLeads.data!) {
      const site = sites.data!.find((s) => s.site_id === row.site_id)!;
      expect(Math.abs(site.form_submits - row.leads)).toBeLessThanOrEqual(1);
      expect(site.visits).toBeGreaterThan(row.leads * 4);
    }
  });

  it("show a funnel that only gets narrower", async () => {
    const site = data.tables.tracking_sites[0]!.id;
    const { data: rows } = await db.rpc("page_funnel_steps", { ...range, p_site_ids: [site] });
    const visits = new Map<string, number>();
    for (const r of rows!) visits.set(r.step, (visits.get(r.step) ?? 0) + r.visits);
    const steps = [
      "Landingpage",
      "Anfrage: Gebäude",
      "Anfrage: Problem",
      "Anfrage: Kontaktdaten",
      "Formular abgeschickt",
    ];
    const counts = steps.map((s) => visits.get(s)!);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    const { data: perf } = await db.rpc("page_performance", { ...range, p_site_ids: [site] });
    expect(perf!.reduce((n, r) => n + r.visits, 0)).toBe(counts[0]);
  });
});

describe("demo mode", () => {
  it("survives a round trip and ignores foreign values", () => {
    const state = { tourSeen: true, readMessages: [demoId(7, 1)], readChannels: [demoId(8, 1)] };
    expect(parseDemoState(serializeDemoState(state))).toEqual(state);
    expect(parseDemoState("on.x.20000000-0000-4000-a000-0000000000a1")).toEqual({
      tourSeen: false,
      readMessages: [],
      readChannels: [],
    });
    expect(parseDemoState(undefined)).toBeNull();
    expect(parseDemoState("off")).toBeNull();
  });

  it("gives way to logins and links to real leads", () => {
    expect(demoRoute("/dashboard")).toBe("demo");
    expect(demoRoute(`/leads/${demoId(5, 1)}`)).toBe("demo");
    expect(demoRoute("/auth/signout")).toBe("end");
    for (const path of ["/login", "/auth/confirm", "/l/token", "/leads/20000000-0000-4000-a000-0000000000a1"])
      expect(demoRoute(path)).toBe("leave");
  });
});
