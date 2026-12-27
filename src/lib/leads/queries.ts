import "server-only";
import { cache } from "react";
import type { LeadStatus, Tables } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/format";
import { BOARD_COLUMNS, BOARD_EXITS, COLUMN_LIMIT, type Board, type BoardColumnStatus } from "./board";
import { isLeadStatus } from "./constants";
import { ORIGIN_COLUMNS, type OriginLead } from "./origin";
import { periodStart, searchFilter, type Period } from "./filters";

export type { Period };

export const PAGE_SIZE = 50;

export interface LeadFilters {
  status: LeadStatus | "open" | "all";
  period: Period;
  q: string;
  clientId: string | null;
  showTests: boolean;
  page: number;
}

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseLeadFilters(sp: SearchParams): LeadFilters {
  const status = first(sp.status);
  const period = first(sp.period);
  const page = Number.parseInt(first(sp.page), 10);
  return {
    status: isLeadStatus(status) || status === "all" ? status : "open",
    period: (["7", "30", "month", "all"] as const).includes(period as Period) ? (period as Period) : "all",
    // Characters with meaning in PostgREST filters are removed.
    q: first(sp.q)
      .replace(/[,()*%\\:"']/g, " ")
      .trim()
      .slice(0, 80),
    clientId: /^[0-9a-f-]{36}$/i.test(first(sp.client)) ? first(sp.client) : null,
    showTests: first(sp.tests) === "1",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export type LeadListItem = Pick<
  Tables<"leads">,
  | "id"
  | "client_id"
  | "created_at"
  | "name"
  | "phone"
  | "postal_code"
  | "status"
  | "is_test"
  | "campaign"
  | "fields"
> &
  OriginLead;

/** Applies the list filters to a leads query (shared by the list and the CSV export). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the builder type differs per select()
function applyFilters<Q extends { not: any; eq: any; gte: any; or: any }>(
  query: Q,
  filters: LeadFilters,
  opts: { admin: boolean },
): Q {
  let q = query;
  if (filters.status === "open") q = q.not("status", "in", "(lost,invalid)");
  else if (filters.status !== "all") q = q.eq("status", filters.status);

  const since = periodStart(filters.period);
  if (since) q = q.gte("created_at", since);

  if (filters.q) q = q.or(searchFilter(filters.q));

  // Test leads are hidden for clients; admins can show them.
  if (!(opts.admin && filters.showTests)) q = q.eq("is_test", false);
  if (opts.admin && filters.clientId) q = q.eq("client_id", filters.clientId);
  return q;
}

export async function listLeads(filters: LeadFilters, opts: { admin: boolean }) {
  const supabase = await createClient();
  const from = (filters.page - 1) * PAGE_SIZE;

  const query = applyFilters(
    supabase
      .from("leads")
      .select(
        `id, client_id, created_at, name, phone, postal_code, status, is_test, campaign, fields, ${ORIGIN_COLUMNS}`,
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1),
    filters,
    opts,
  );

  const { data, error, count } = await query;
  if (error) throw error;
  return { leads: data, total: count ?? 0 };
}

/** Newest leads matching a search word, in any status. Test leads stay out, also for admins. */
export async function searchLeads(q: string, limit = 7) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .select("id, client_id, created_at, name, phone, postal_code, status, fields")
    .eq("is_test", false)
    .or(searchFilter(q))
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

/** The free-text problem from the form, if the client asks for it. */
export function leadProblem(fields: Tables<"leads">["fields"]): string | null {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return null;
  return typeof fields.problem === "string" && fields.problem ? fields.problem : null;
}

const VALUE_PAGE = 1000;

/** Sum of all order values matching the filters, also beyond the loaded cards. */
async function sumOrderValues(filters: LeadFilters, opts: { admin: boolean }) {
  const supabase = await createClient();
  let sum = 0;
  for (let from = 0; ; from += VALUE_PAGE) {
    const { data, error } = await applyFilters(
      supabase
        .from("leads")
        .select("deal_value")
        .gt("deal_value", 0)
        .order("id")
        .range(from, from + VALUE_PAGE - 1),
      { ...filters, status: "won" },
      opts,
    );
    if (error) throw error;
    sum += data.reduce((acc, row) => acc + Number(row.deal_value), 0);
    if (data.length < VALUE_PAGE) return sum;
  }
}

/** Leads per status for the pipeline board. The status filter is ignored: the columns are the statuses. */
export async function getBoard(
  filters: LeadFilters,
  opts: { admin: boolean; clientNames: Map<string, string> },
): Promise<Board> {
  const supabase = await createClient();
  const now = new Date();

  const loadColumn = async (status: BoardColumnStatus) => {
    const { data, error, count } = await applyFilters(
      supabase
        .from("leads")
        .select("id, client_id, created_at, name, phone, postal_code, status, is_test, fields, deal_value", {
          count: "exact",
        })
        .order("created_at", { ascending: false })
        .limit(COLUMN_LIMIT),
      { ...filters, status },
      opts,
    );
    if (error) throw error;
    const leads = data.map((lead) => ({
      id: lead.id,
      status: lead.status,
      title: lead.name || lead.phone || "Ohne Namen",
      problem: leadProblem(lead.fields),
      postalCode: lead.postal_code,
      phone: lead.phone,
      clientName: opts.clientNames.get(lead.client_id) ?? null,
      isTest: lead.is_test,
      createdAt: lead.created_at,
      age: formatRelative(lead.created_at, now),
      dealValue: lead.deal_value !== null ? Number(lead.deal_value) : null,
    }));
    const total = count ?? leads.length;
    const loaded = leads.reduce((acc, lead) => acc + (lead.dealValue ?? 0), 0);
    const value = status === "won" && total > leads.length ? await sumOrderValues(filters, opts) : loaded;
    return [status, { leads, total, value }] as const;
  };

  const countExit = async (status: (typeof BOARD_EXITS)[number]) => {
    const { error, count } = await applyFilters(
      supabase.from("leads").select("id", { count: "exact", head: true }),
      { ...filters, status },
      opts,
    );
    if (error) throw error;
    return [status, count ?? 0] as const;
  };

  const [columns, exits] = await Promise.all([
    Promise.all(BOARD_COLUMNS.map(loadColumn)),
    Promise.all(BOARD_EXITS.map(countExit)),
  ]);
  return {
    columns: Object.fromEntries(columns) as Board["columns"],
    exits: Object.fromEntries(exits) as Board["exits"],
  };
}

export const EXPORT_LIMIT = 5000;

/** All leads matching the filters (up to EXPORT_LIMIT), with the client's field labels. */
export async function exportLeads(filters: LeadFilters, opts: { admin: boolean }) {
  const supabase = await createClient();
  const query = applyFilters(
    supabase
      .from("leads")
      .select(`*, clients(name, field_config), ${ORIGIN_COLUMNS}`)
      .order("created_at", { ascending: false })
      .limit(EXPORT_LIMIT),
    filters,
    opts,
  );
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/** Figures per client. Cached per request: the menu badge and the page both use them. */
export const getLeadStats = cache(async (clientId: string | null) => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lead_stats", { p_client_id: clientId });
  if (error) throw error;
  return data.map((row) => ({
    clientId: row.client_id,
    total: Number(row.total),
    newCount: Number(row.new_count),
    thisMonth: Number(row.this_month),
    contacted: Number(row.contacted),
    won: Number(row.won),
    wonValue: Number(row.won_value),
  }));
});

export type LeadStats = Awaited<ReturnType<typeof getLeadStats>>[number];

export async function getLead(id: string) {
  const supabase = await createClient();
  const [{ data: lead }, { data: events }] = await Promise.all([
    supabase
      .from("leads")
      .select(`*, clients(name, field_config), ${ORIGIN_COLUMNS}`)
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("lead_events")
      .select("id, type, from_status, to_status, note, created_at, actor, profiles(full_name)")
      .eq("lead_id", id)
      .order("created_at", { ascending: false }),
  ]);
  return lead ? { lead, events: events ?? [] } : null;
}

export async function listClients() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").select("id, name, slug, active").order("name");
  if (error) throw error;
  return data;
}
