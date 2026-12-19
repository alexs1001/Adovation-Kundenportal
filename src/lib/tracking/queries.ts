import "server-only";
import type { Tables } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import type { PerfRow } from "./performance";
import type { StepRow } from "./steps";

export type TrackingSite = Tables<"tracking_sites">;

/** Tracked sites of a client. RLS: admins and the client's own users. */
export async function listTrackingSites(clientId: string): Promise<TrackingSite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tracking_sites")
    .select("*")
    .eq("client_id", clientId)
    .order("created_at");
  if (error) throw error;
  return data;
}

/** Whether the client has ever received a tracking event (for the empty state). */
export async function hasPageEvents(clientId: string, siteId: string | null): Promise<boolean> {
  const supabase = await createClient();
  let query = supabase.from("page_events").select("id").eq("client_id", clientId).limit(1);
  if (siteId) query = query.eq("site_id", siteId);
  const { data, error } = await query;
  if (error) throw error;
  return data.length > 0;
}

export async function getPerformance(
  clientId: string,
  from: string,
  to: string,
  siteId: string | null,
): Promise<PerfRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("page_performance", {
    p_client_id: clientId,
    p_from: from,
    p_to: to,
    p_site_id: siteId,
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

/** All tracked sites with their client (admins see all, RLS applies). */
export async function listAllTrackingSites() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tracking_sites")
    .select("id, client_id, site_id, label, domains, clients(name, active, show_performance)")
    .order("created_at");
  if (error) throw error;
  return data;
}

export async function getFunnelSteps(
  clientId: string,
  from: string,
  to: string,
  siteId: string | null,
): Promise<StepRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("page_funnel_steps", {
    p_client_id: clientId,
    p_from: from,
    p_to: to,
    p_site_id: siteId,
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
