import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface ReportRow {
  clientId: string;
  total: number;
  invalid: number;
  openNew: number;
  contacted: number;
  appointments: number;
  won: number;
  lost: number;
  wonValue: number;
  /** Average minutes from arrival to the first status change; null if none. */
  avgFirstResponseMinutes: number | null;
}

export const EMPTY_REPORT: ReportRow = {
  clientId: "",
  total: 0,
  invalid: 0,
  openNew: 0,
  contacted: 0,
  appointments: 0,
  won: 0,
  lost: 0,
  wonValue: 0,
  avgFirstResponseMinutes: null,
};

/** Per-client figures for leads that arrived in [from, to). RLS limits the rows. */
export async function getReport(clientId: string | null, from: string | null, to: string | null) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lead_report", {
    p_client_id: clientId,
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  return data.map((r): ReportRow => ({
    clientId: r.client_id,
    total: Number(r.total),
    invalid: Number(r.invalid),
    openNew: Number(r.open_new),
    contacted: Number(r.contacted),
    appointments: Number(r.appointments),
    won: Number(r.won),
    lost: Number(r.lost),
    wonValue: Number(r.won_value),
    avgFirstResponseMinutes:
      r.avg_first_response_minutes === null ? null : Number(r.avg_first_response_minutes),
  }));
}

/** Sums rows of several clients; the response time is weighted by contacted leads. */
export function combineReports(rows: ReportRow[]): ReportRow {
  let weighted = 0;
  let weight = 0;
  const sum = rows.reduce<ReportRow>((acc, r) => {
    if (r.avgFirstResponseMinutes !== null && r.contacted > 0) {
      weighted += r.avgFirstResponseMinutes * r.contacted;
      weight += r.contacted;
    }
    return {
      ...acc,
      total: acc.total + r.total,
      invalid: acc.invalid + r.invalid,
      openNew: acc.openNew + r.openNew,
      contacted: acc.contacted + r.contacted,
      appointments: acc.appointments + r.appointments,
      won: acc.won + r.won,
      lost: acc.lost + r.lost,
      wonValue: acc.wonValue + r.wonValue,
    };
  }, EMPTY_REPORT);
  return { ...sum, avgFirstResponseMinutes: weight > 0 ? Math.round(weighted / weight) : null };
}

export interface MonthRow {
  month: string;
  leads: number;
  won: number;
  wonValue: number;
}

export async function getMonthly(clientId: string | null, months = 12): Promise<MonthRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lead_monthly", { p_client_id: clientId, p_months: months });
  if (error) throw error;
  return data.map((r) => ({
    month: r.month,
    leads: Number(r.leads),
    won: Number(r.won),
    wonValue: Number(r.won_value),
  }));
}
