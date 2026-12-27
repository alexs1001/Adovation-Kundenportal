import "server-only";
import type { SiteKind } from "@/lib/database.types";
import { formatRelative } from "@/lib/format";
import { describeDue, OPEN_STATUSES } from "@/lib/leads/follow-up";
import { leadProblem } from "@/lib/leads/queries";
import { createClient } from "@/lib/supabase/server";
import { berlinToday } from "@/lib/tracking/range";
import { getPerformance, hasPageEvents, listTrackingSites } from "@/lib/tracking/queries";
import { attentionReason, STALE_AFTER_DAYS, type AttentionLead } from "./attention";
import { firstResponses, type DashboardRows } from "./metrics";
import type { DashboardRange } from "./range";

/*
 * Everything runs as the logged-in user, so RLS decides what is counted. `clientId`
 * only narrows it down: for clients to themselves, for admins to a chosen client.
 */

const PAGE = 1000;

/** Supabase answers with at most 1000 rows, so longer lists come in pages. */
async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

export async function loadDashboardRows(
  clientId: string | null,
  range: DashboardRange,
  opts: { campaigns: boolean; website: boolean },
): Promise<DashboardRows> {
  const supabase = await createClient();
  const from = range.previous.from;
  const to = range.to;

  const leads = allRows((a, b) => {
    const query = supabase
      .from("leads")
      .select("created_at, status")
      .eq("is_test", false)
      .gte("created_at", from)
      .lt("created_at", to)
      .order("created_at")
      .order("id")
      .range(a, b);
    return clientId ? query.eq("client_id", clientId) : query;
  });

  const orders = allRows((a, b) => {
    const query = supabase
      .from("leads")
      .select("closed_at, deal_value")
      .eq("is_test", false)
      .eq("status", "won")
      .gte("closed_at", from)
      .lt("closed_at", to)
      .order("closed_at")
      .order("id")
      .range(a, b);
    return clientId ? query.eq("client_id", clientId) : query;
  });

  const responses = allRows((a, b) => {
    const query = supabase
      .from("lead_events")
      .select("lead_id, created_at, leads!inner(created_at, is_test, client_id, status)")
      .eq("type", "status_change")
      .eq("from_status", "new")
      .eq("leads.is_test", false)
      .neq("leads.status", "invalid")
      .gte("leads.created_at", from)
      .lt("leads.created_at", to)
      .order("created_at")
      .order("id")
      .range(a, b);
    return clientId ? query.eq("leads.client_id", clientId) : query;
  });

  const visits = async (): Promise<DashboardRows["visits"]> => {
    if (!clientId || (!opts.campaigns && !opts.website)) return null;
    const sites = await listTrackingSites(clientId);
    const idsOf = (kind: SiteKind) => sites.filter((s) => s.kind === kind).map((s) => s.id);
    // Campaigns and website are never added up. Campaigns come first: they are what is paid for.
    const candidates = [
      ...(opts.campaigns ? [{ area: "campaigns" as const, ids: idsOf("landing_page") }] : []),
      ...(opts.website ? [{ area: "website" as const, ids: idsOf("website") }] : []),
    ];
    for (const { area, ids } of candidates) {
      if (!(await hasPageEvents(ids))) continue;
      const [current, previous] = await Promise.all([
        getPerformance(clientId, range.from, range.to, ids),
        getPerformance(clientId, range.previous.from, range.previous.to, ids),
      ]);
      return { area, current, previous };
    }
    return null;
  };

  const [leadRows, orderRows, responseRows, visitRows] = await Promise.all([
    leads,
    orders,
    responses,
    visits(),
  ]);
  return {
    leads: leadRows.map((l) => ({ createdAt: l.created_at, status: l.status })),
    orders: orderRows.map((o) => ({
      closedAt: o.closed_at!,
      value: o.deal_value === null ? null : Number(o.deal_value),
    })),
    responses: firstResponses(
      responseRows.map((r) => ({
        leadId: r.lead_id,
        createdAt: r.leads.created_at,
        respondedAt: r.created_at,
      })),
    ),
    visits: visitRows,
  };
}

/** Requests in the last 7 days and in the 7 days before. */
export async function loadWeek(clientId: string | null, now: Date) {
  const supabase = await createClient();
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const count = async (from: string, to: string) => {
    const query = supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("is_test", false)
      .neq("status", "invalid")
      .gte("created_at", from)
      .lt("created_at", to);
    const { count: n, error } = await (clientId ? query.eq("client_id", clientId) : query);
    if (error) throw error;
    return n ?? 0;
  };
  const [week, before] = await Promise.all([count(ago(7), now.toISOString()), count(ago(14), ago(7))]);
  return { week, before };
}

export const ATTENTION_LIMIT = 5;
/** Open leads looked at for "no news for a while"; the oldest come first. */
const STALE_CANDIDATES = 200;

const attentionColumns =
  "id, client_id, created_at, closed_at, name, phone, status, fields, deal_value, follow_up_on, follow_up_note" as const;

/** Due follow-ups first, then new leads, then leads without news for a while, then orders without a value. */
export async function loadAttention(clientId: string | null, clientNames: Map<string, string>, now: Date) {
  const supabase = await createClient();

  const today = berlinToday(now);

  const due = supabase
    .from("leads")
    .select(attentionColumns, { count: "exact" })
    .eq("is_test", false)
    .in("status", OPEN_STATUSES)
    .lte("follow_up_on", today)
    .order("follow_up_on")
    .order("created_at")
    .limit(ATTENTION_LIMIT);
  const fresh = supabase
    .from("leads")
    .select(attentionColumns, { count: "exact" })
    .eq("is_test", false)
    .eq("status", "new")
    .is("follow_up_on", null)
    .order("created_at", { ascending: false })
    .limit(ATTENTION_LIMIT);
  const quiet = supabase
    .from("leads")
    .select(`${attentionColumns}, lead_events(created_at)`)
    .eq("is_test", false)
    .in("status", ["contacted", "appointment"])
    .is("follow_up_on", null)
    .lt("created_at", new Date(now.getTime() - STALE_AFTER_DAYS.contacted! * 86_400_000).toISOString())
    .order("created_at", { ascending: true })
    .order("created_at", { ascending: false, referencedTable: "lead_events" })
    .limit(1, { referencedTable: "lead_events" })
    .limit(STALE_CANDIDATES);
  const valueless = supabase
    .from("leads")
    .select(attentionColumns, { count: "exact" })
    .eq("is_test", false)
    .eq("status", "won")
    .is("deal_value", null)
    .order("closed_at", { ascending: false })
    .limit(ATTENTION_LIMIT);

  const [a, b, c, d] = await Promise.all([
    clientId ? fresh.eq("client_id", clientId) : fresh,
    clientId ? quiet.eq("client_id", clientId) : quiet,
    clientId ? valueless.eq("client_id", clientId) : valueless,
    clientId ? due.eq("client_id", clientId) : due,
  ]);
  if (a.error) throw a.error;
  if (b.error) throw b.error;
  if (c.error) throw c.error;
  if (d.error) throw d.error;

  type Row = (typeof a.data)[number] & { lead_events?: { created_at: string }[] };
  const toItem = (l: Row): AttentionLead | null => {
    const lastEventAt = l.lead_events?.[0]?.created_at ?? null;
    const reason = attentionReason(
      {
        status: l.status,
        createdAt: l.created_at,
        lastEventAt,
        dealValue: l.deal_value === null ? null : Number(l.deal_value),
        followUpOn: l.follow_up_on,
      },
      now,
    );
    if (!reason) return null;
    const planned = reason === "follow_up" || reason === "follow_up_late";
    const since = reason === "stale" ? (lastEventAt ?? l.created_at) : (l.closed_at ?? l.created_at);
    return {
      id: l.id,
      title: l.name || l.phone || "Ohne Namen",
      phone: l.phone,
      problem: (planned && l.follow_up_note) || leadProblem(l.fields),
      clientName: clientId ? null : (clientNames.get(l.client_id) ?? null),
      status: l.status,
      reason,
      since: planned ? describeDue(l.follow_up_on!, today) : formatRelative(since, now),
    };
  };
  const present = (i: AttentionLead | null): i is AttentionLead => i !== null;
  const stale = (b.data as Row[]).map(toItem).filter(present);
  return {
    items: [
      ...(d.data as Row[]).map(toItem),
      ...(a.data as Row[]).map(toItem),
      ...stale,
      ...(c.data as Row[]).map(toItem),
    ]
      .filter(present)
      .slice(0, ATTENTION_LIMIT),
    dueCount: d.count ?? 0,
    newCount: a.count ?? 0,
    staleCount: stale.length,
    noValueCount: c.count ?? 0,
  };
}

export type Attention = Awaited<ReturnType<typeof loadAttention>>;

export async function loadLatestLeads(clientId: string | null, limit = 5) {
  const supabase = await createClient();
  const query = supabase
    .from("leads")
    .select("id, client_id, created_at, name, phone, postal_code, status, fields")
    .eq("is_test", false)
    .neq("status", "invalid")
    .order("created_at", { ascending: false })
    .limit(limit);
  const { data, error } = await (clientId ? query.eq("client_id", clientId) : query);
  if (error) throw error;
  return data;
}

export interface Activity {
  id: string;
  type: "lead" | "status_change" | "note" | "reminder_sent";
  at: string;
  leadId: string;
  leadTitle: string;
  toStatus: string | null;
  note: string | null;
  /** null: the system. */
  actor: { id: string; name: string | null } | null;
}

/** What happened last, newest first: arrivals, status changes, notes and reminders. */
export async function loadActivity(clientId: string | null, limit = 5): Promise<Activity[]> {
  const supabase = await createClient();
  const eventQuery = supabase
    .from("lead_events")
    .select(
      "id, type, to_status, note, created_at, actor, lead_id, profiles(full_name), leads!inner(name, phone, is_test, client_id)",
    )
    // Notification mails accompany every lead, they would only repeat its arrival.
    .in("type", ["status_change", "note", "reminder_sent"])
    .eq("leads.is_test", false)
    .order("created_at", { ascending: false })
    .limit(limit);
  const [events, leads] = await Promise.all([
    clientId ? eventQuery.eq("leads.client_id", clientId) : eventQuery,
    loadLatestLeads(clientId, limit),
  ]);
  if (events.error) throw events.error;

  return [
    ...events.data.map((e): Activity => ({
      id: e.id,
      type: e.type as Activity["type"],
      at: e.created_at,
      leadId: e.lead_id,
      leadTitle: e.leads.name || e.leads.phone || "Ohne Namen",
      toStatus: e.to_status,
      note: e.note,
      actor: e.actor ? { id: e.actor, name: e.profiles?.full_name ?? null } : null,
    })),
    ...leads.map((l): Activity => ({
      id: `lead-${l.id}`,
      type: "lead",
      at: l.created_at,
      leadId: l.id,
      leadTitle: l.name || l.phone || "Ohne Namen",
      toStatus: null,
      note: leadProblem(l.fields),
      actor: null,
    })),
  ]
    .sort((x, y) => Date.parse(y.at) - Date.parse(x.at))
    .slice(0, limit);
}
