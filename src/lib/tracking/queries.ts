import "server-only";
import type { SiteKind, Tables } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import type { PerfRow } from "./performance";
import type { StepRow } from "./steps";

export type TrackingSite = Tables<"tracking_sites">;

/** Landing pages and websites of a client. RLS: admins and the client's own users. */
export async function listTrackingSites(clientId: string, kind?: SiteKind): Promise<TrackingSite[]> {
  const supabase = await createClient();
  const query = supabase.from("tracking_sites").select("*").eq("client_id", clientId).order("created_at");
  const { data, error } = await (kind ? query.eq("kind", kind) : query);
  if (error) throw error;
  return data;
}

/** Whether any of these sites has ever counted a visit. */
export async function hasPageEvents(siteIds: string[]): Promise<boolean> {
  if (siteIds.length === 0) return false;
  const supabase = await createClient();
  const { data, error } = await supabase.from("page_events").select("id").in("site_id", siteIds).limit(1);
  if (error) throw error;
  return data.length > 0;
}

export async function getPerformance(
  clientId: string,
  from: string,
  to: string,
  siteIds: string[],
): Promise<PerfRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("page_performance", {
    p_client_id: clientId,
    p_from: from,
    p_to: to,
    p_site_ids: siteIds,
  });
  if (error) throw error;
  return data.map((r) => ({
    day: r.day,
    source: r.source,
    device: r.device,
    variant: r.variant,
    visits: Number(r.visits),
    formViews: Number(r.form_views),
    formSubmits: Number(r.form_submits),
    bookingViews: Number(r.booking_views),
    bookings: Number(r.bookings),
  }));
}

export interface SiteSummary {
  siteId: string;
  visits: number;
  formSubmits: number;
  bookingViews: number;
  bookings: number;
  lastEventAt: string | null;
}

/** Visits and conversions per visible site in [from, to), plus its latest event ever. */
export async function getSiteSummaries(from: string, to: string): Promise<Map<string, SiteSummary>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("page_site_summary", { p_from: from, p_to: to });
  if (error) throw error;
  return new Map(
    data.map((r) => [
      r.site_id,
      {
        siteId: r.site_id,
        visits: Number(r.visits),
        formSubmits: Number(r.form_submits),
        bookingViews: Number(r.booking_views),
        bookings: Number(r.bookings),
        lastEventAt: r.last_event_at,
      },
    ]),
  );
}

export interface SiteLeads {
  leads: number;
  contacted: number;
  won: number;
  wonValue: number;
}

/** Requests and orders per site for leads that arrived in [from, to). Without tests and spam. */
export async function getSiteLeads(
  clientId: string,
  from: string,
  to: string,
): Promise<Map<string, SiteLeads>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("site_lead_summary", {
    p_client_id: clientId,
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  return new Map(
    data.map((r) => [
      r.site_id,
      {
        leads: Number(r.leads),
        contacted: Number(r.contacted),
        won: Number(r.won),
        wonValue: Number(r.won_value),
      },
    ]),
  );
}

/** Visited pages of a website, most visitors first. */
export async function getSitePages(siteIds: string[], from: string, to: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("site_pages", { p_site_ids: siteIds, p_from: from, p_to: to });
  if (error) throw error;
  return data.map((r) => ({ path: r.path, visitors: Number(r.visitors), views: Number(r.views) }));
}

/** All tracked sites with their client (admins see all, RLS applies). */
export async function listAllTrackingSites() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tracking_sites")
    .select(
      "id, client_id, site_id, label, domains, kind, campaign_id, clients(name), campaigns(name, ended_at)",
    )
    .order("created_at");
  if (error) throw error;
  return data;
}

export async function getFunnelSteps(
  clientId: string,
  from: string,
  to: string,
  siteIds: string[],
): Promise<StepRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("page_funnel_steps", {
    p_client_id: clientId,
    p_from: from,
    p_to: to,
    p_site_ids: siteIds,
  });
  if (error) throw error;
  return data.map((r) => ({
    step: r.step,
    kind: r.kind,
    source: r.source,
    device: r.device,
    variant: r.variant,
    visits: Number(r.visits),
    ended: Number(r.ended),
    positionSum: Number(r.position_sum),
    timeSum: Number(r.time_sum),
    timeCount: Number(r.time_count),
  }));
}
