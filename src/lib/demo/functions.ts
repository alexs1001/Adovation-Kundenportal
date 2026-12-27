import type { Database } from "@/lib/database.types";
import { berlinMidnight } from "@/lib/reports/range";
import { berlinToday } from "@/lib/tracking/range";
import { DEMO_USER_ID, type DemoData, type DemoVisit } from "./data";

/**
 * The reading Postgres functions of supabase/migrations, computed from the demo data.
 * There is only one client, so p_client_id does not have to be looked at.
 */
type Functions = Database["public"]["Functions"];
type Impl<K extends keyof Functions> = (
  data: DemoData,
  args: Functions[K]["Args"],
) => Functions[K]["Returns"];

type Lead = DemoData["tables"]["leads"][number];

const within = (at: number, from?: string | null, to?: string | null) =>
  (!from || at >= Date.parse(from)) && (!to || at < Date.parse(to));
const leadsIn = (data: DemoData, from?: string | null, to?: string | null) =>
  data.tables.leads.filter((l) => !l.is_test && within(Date.parse(l.created_at), from, to));
const count = <T>(rows: readonly T[], test: (row: T) => boolean) => rows.filter(test).length;
const orderValue = (leads: readonly Lead[]) =>
  leads.reduce((sum, l) => sum + (l.status === "won" ? (l.deal_value ?? 0) : 0), 0);
const isContacted = (l: Lead) => ["contacted", "appointment", "won", "lost"].includes(l.status);

function groupBy<T>(rows: readonly T[], key: (row: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const group = groups.get(k);
    if (group) group.push(row);
    else groups.set(k, [row]);
  }
  return [...groups.values()];
}

const visitsIn = (data: DemoData, siteIds: readonly string[] | null | undefined, from: string, to: string) =>
  data.visits.filter((v) => (!siteIds || siteIds.includes(v.siteId)) && within(v.at, from, to));
const segment = (v: DemoVisit) => `${v.source}|${v.device}|${v.variant}`;
/** Same rule as page_stage(): the form counts as opened from its first step on. */
const sawForm = (v: DemoVisit) =>
  v.submittedAt !== null || v.steps.some((s) => /anfrage|kontakt/i.test(s.name));
const submitted = (v: DemoVisit) => v.submittedAt !== null;

const lead_stats: Impl<"lead_stats"> = (data) => {
  const leads = leadsIn(data);
  const month = berlinToday(new Date(data.now)).slice(0, 7);
  const valid = leads.filter((l) => l.status !== "invalid");
  return [
    {
      client_id: data.tables.clients[0]!.id,
      total: valid.length,
      new_count: count(leads, (l) => l.status === "new"),
      this_month: count(valid, (l) => berlinToday(new Date(l.created_at)).startsWith(month)),
      contacted: count(leads, isContacted),
      won: count(leads, (l) => l.status === "won"),
      won_value: orderValue(leads),
    },
  ];
};

const lead_report: Impl<"lead_report"> = (data, { p_from, p_to }) => {
  const leads = leadsIn(data, p_from, p_to);
  if (leads.length === 0) return [];
  const firstResponse = new Map<string, number>();
  for (const e of data.tables.lead_events) {
    if (e.type !== "status_change" || e.from_status !== "new") continue;
    const at = Date.parse(e.created_at);
    firstResponse.set(e.lead_id, Math.min(at, firstResponse.get(e.lead_id) ?? Infinity));
  }
  const minutes = leads.flatMap((l) => {
    const at = firstResponse.get(l.id);
    return at === undefined ? [] : [(at - Date.parse(l.created_at)) / 60_000];
  });
  const has = (...statuses: string[]) => count(leads, (l) => statuses.includes(l.status));
  return [
    {
      client_id: data.tables.clients[0]!.id,
      total: leads.length - has("invalid"),
      invalid: has("invalid"),
      open_new: has("new"),
      contacted: count(leads, isContacted),
      appointments: has("appointment", "won"),
      won: has("won"),
      lost: has("lost"),
      won_value: orderValue(leads),
      avg_first_response_minutes:
        minutes.length > 0 ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null,
    },
  ];
};

const lead_monthly: Impl<"lead_monthly"> = (data, { p_months = 12 }) => {
  const [year, month] = berlinToday(new Date(data.now)).split("-").map(Number);
  return Array.from({ length: p_months }, (_, i) => {
    const index = month! - p_months + i;
    const from = berlinMidnight(year!, index, 1).toISOString();
    const leads = leadsIn(data, from, berlinMidnight(year!, index + 1, 1).toISOString());
    return {
      month: berlinToday(new Date(from)),
      leads: count(leads, (l) => l.status !== "invalid"),
      won: count(leads, (l) => l.status === "won"),
      won_value: orderValue(leads),
    };
  });
};

const page_performance: Impl<"page_performance"> = (data, { p_from, p_to, p_site_ids }) =>
  groupBy(visitsIn(data, p_site_ids, p_from, p_to), (v) => `${v.day}|${segment(v)}`)
    .map((visits) => ({
      day: visits[0]!.day,
      source: visits[0]!.source,
      device: visits[0]!.device,
      variant: visits[0]!.variant,
      visits: visits.length,
      form_views: count(visits, sawForm),
      form_submits: count(visits, submitted),
      booking_views: 0,
      bookings: 0,
    }))
    .sort((a, b) => a.day.localeCompare(b.day));

const page_funnel_steps: Impl<"page_funnel_steps"> = (data, { p_from, p_to, p_site_ids }) => {
  const reached = visitsIn(data, p_site_ids, p_from, p_to).flatMap((visit) => {
    // A page seen twice counts where it was seen first.
    const steps: { name: string; kind: "page" | "form_submit"; at: number }[] = [];
    for (const s of visit.steps)
      if (!steps.some((x) => x.name === s.name)) steps.push({ name: s.name, kind: "page", at: s.at });
    if (visit.submittedAt !== null)
      steps.push({ name: "Formular abgeschickt", kind: "form_submit", at: visit.submittedAt });
    return steps.map((s, i) => ({ visit, ...s, position: i + 1, nextAt: steps[i + 1]?.at ?? null }));
  });
  return groupBy(reached, (r) => `${r.kind}|${r.name}|${segment(r.visit)}`).map((rows) => {
    const { visit, name, kind } = rows[0]!;
    const moved = rows.filter((r) => r.nextAt !== null);
    return {
      step: name,
      kind,
      source: visit.source,
      device: visit.device,
      variant: visit.variant,
      visits: rows.length,
      ended: rows.length - moved.length,
      position_sum: rows.reduce((sum, r) => sum + r.position, 0),
      time_sum: moved.reduce((sum, r) => sum + (r.nextAt! - r.at) / 1000, 0),
      time_count: moved.length,
    };
  });
};

const page_site_summary: Impl<"page_site_summary"> = (data, { p_from, p_to }) =>
  data.tables.tracking_sites.map(({ id }) => {
    const visits = visitsIn(data, [id], p_from, p_to);
    const last = data.visits.reduce((max, v) => (v.siteId === id ? Math.max(max, v.at) : max), 0);
    return {
      site_id: id,
      visits: visits.length,
      form_submits: count(visits, submitted),
      booking_views: 0,
      bookings: 0,
      last_event_at: last > 0 ? new Date(last).toISOString() : null,
    };
  });

const site_pages: Impl<"site_pages"> = (data, { p_site_ids, p_from, p_to }) => {
  const pages = visitsIn(data, p_site_ids, p_from, p_to).flatMap((visit) =>
    visit.steps.map((s) => ({ visit, path: s.name })),
  );
  return groupBy(pages, (p) => p.path)
    .map((views) => ({
      path: views[0]!.path,
      visitors: new Set(views.map((v) => v.visit)).size,
      views: views.length,
    }))
    .sort((a, b) => b.visitors - a.visitors || b.views - a.views);
};

const site_lead_summary: Impl<"site_lead_summary"> = (data, { p_from, p_to }) =>
  groupBy(
    leadsIn(data, p_from, p_to).filter((l) => l.site_id && l.status !== "invalid"),
    (l) => l.site_id!,
  ).map((leads) => ({
    site_id: leads[0]!.site_id!,
    leads: leads.length,
    contacted: count(leads, (l) => l.status !== "new"),
    won: count(leads, (l) => l.status === "won"),
    won_value: orderValue(leads),
  }));

const chat_overview: Impl<"chat_overview"> = ({ tables }) =>
  tables.chat_channels.map((c) => {
    const messages = tables.chat_messages.filter((m) => m.channel_id === c.id && !m.deleted_at);
    const last = messages.reduce<(typeof messages)[number] | null>(
      (latest, m) => (latest && latest.created_at > m.created_at ? latest : m),
      null,
    );
    const reads = tables.chat_reads.filter((r) => r.channel_id === c.id);
    const ownReadAt =
      reads.find((r) => r.user_id === DEMO_USER_ID)?.last_read_at ??
      tables.profiles.find((p) => p.id === DEMO_USER_ID)!.created_at;
    return {
      channel_id: c.id,
      client_id: c.client_id,
      client_name: tables.clients[0]!.name,
      name: c.name,
      is_default: c.is_default,
      archived: c.archived_at !== null,
      version: c.version,
      last_at: last?.created_at ?? null,
      last_body: last?.body ?? null,
      last_author: last?.author_name ?? null,
      last_side: last?.author_side ?? null,
      last_file: last?.file_name ?? null,
      unread: count(messages, (m) => m.author_id !== DEMO_USER_ID && m.created_at > ownReadAt),
      own_read_at: ownReadAt,
      other_read_at: reads.find((r) => r.side === "team")?.last_read_at ?? null,
    };
  });

const FUNCTIONS = {
  chat_overview,
  lead_stats,
  lead_report,
  lead_monthly,
  page_performance,
  page_funnel_steps,
  page_site_summary,
  site_pages,
  site_lead_summary,
};

/** Undefined for functions that write or are not known here. */
export function callDemoFunction(data: DemoData, name: string, args: unknown): unknown[] | undefined {
  if (!Object.hasOwn(FUNCTIONS, name)) return undefined;
  const fn = FUNCTIONS[name as keyof typeof FUNCTIONS] as (data: DemoData, args: unknown) => unknown[];
  return fn(data, args);
}
