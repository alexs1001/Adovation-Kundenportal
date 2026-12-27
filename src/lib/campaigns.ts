import "server-only";
import type { Tables } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { getSiteLeads, getSiteSummaries, type TrackingSite } from "@/lib/tracking/queries";
import { parsePerfRange } from "@/lib/tracking/range";
import { pageResults, sumSiteLeads, type PageResults } from "@/lib/tracking/results";

export interface Campaign extends Tables<"campaigns"> {
  /** Landing pages, oldest first. */
  sites: TrackingSite[];
}

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** Campaigns of a client, running ones first. RLS: admins and the client's own users. */
export async function listCampaigns(clientId: string): Promise<Campaign[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .select("*, sites:tracking_sites(*)")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false })
    .order("created_at", { referencedTable: "tracking_sites" });
  if (error) throw error;
  return data.sort((a, b) => Number(a.ended_at !== null) - Number(b.ended_at !== null));
}

export async function getCampaign(clientId: string, id: string): Promise<Campaign | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .select("*, sites:tracking_sites(*)")
    .eq("client_id", clientId)
    .eq("id", id)
    .order("created_at", { referencedTable: "tracking_sites" })
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Figures of each campaign for the last 30 days, by campaign id. */
export async function campaignResults(
  clientId: string,
  campaigns: Campaign[],
): Promise<Map<string, PageResults>> {
  const range = parsePerfRange({ period: "30" });
  const [visits, leads] = await Promise.all([
    getSiteSummaries(range.from, range.to),
    getSiteLeads(clientId, range.from, range.to),
  ]);
  return new Map(
    campaigns.map((c) => {
      const ids = c.sites.map((s) => s.id);
      const sum = (key: "visits" | "formSubmits") =>
        ids.reduce((n, id) => n + (visits.get(id)?.[key] ?? 0), 0);
      const input = {
        visits: sum("visits"),
        formSubmits: sum("formSubmits"),
        leads: sumSiteLeads(leads, ids),
      };
      return [c.id, pageResults(input, input).current];
    }),
  );
}
