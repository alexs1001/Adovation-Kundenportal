import "server-only";
import type { Tables } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import type { PerfRow } from "./performance";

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
