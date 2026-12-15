import "server-only";
import type { LeadStatus, Tables } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { isLeadStatus } from "./constants";

export const PAGE_SIZE = 50;

export type Period = "7" | "30" | "month" | "all";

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

function periodStart(period: Period, now = new Date()): string | null {
  if (period === "all") return null;
  if (period === "month") {
    const berlin = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Berlin" }));
    const offset = berlin.getTime() - now.getTime();
    return new Date(new Date(berlin.getFullYear(), berlin.getMonth(), 1).getTime() - offset).toISOString();
  }
  return new Date(now.getTime() - Number(period) * 86_400_000).toISOString();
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
>;

export async function listLeads(filters: LeadFilters, opts: { admin: boolean }) {
  const supabase = await createClient();
  const from = (filters.page - 1) * PAGE_SIZE;

  let query = supabase
    .from("leads")
    .select("id, client_id, created_at, name, phone, postal_code, status, is_test, campaign, fields", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  if (filters.status === "open") query = query.not("status", "in", "(lost,invalid)");
  else if (filters.status !== "all") query = query.eq("status", filters.status);

  const since = periodStart(filters.period);
  if (since) query = query.gte("created_at", since);

  if (filters.q) {
    const like = `%${filters.q}%`;
    query = query.or(`name.ilike.${like},phone.ilike.${like},postal_code.ilike.${like},email.ilike.${like}`);
  }

  // Test leads are hidden for clients; admins can show them.
  if (!(opts.admin && filters.showTests)) query = query.eq("is_test", false);
  if (opts.admin && filters.clientId) query = query.eq("client_id", filters.clientId);

  const { data, error, count } = await query;
  if (error) throw error;
  return { leads: data, total: count ?? 0 };
}

export async function getLeadStats(clientId: string | null) {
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
}

export type LeadStats = Awaited<ReturnType<typeof getLeadStats>>[number];

export async function getLead(id: string) {
  const supabase = await createClient();
  const [{ data: lead }, { data: events }] = await Promise.all([
    supabase.from("leads").select("*, clients(name, field_config)").eq("id", id).maybeSingle(),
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
