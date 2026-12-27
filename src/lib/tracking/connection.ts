import "server-only";
import { lookup } from "node:dns/promises";
import type { Tables } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import type { ConnectionState } from "./check-view";
import type { TrackingSite } from "./queries";
import { checkCode } from "./site-check";

export interface SiteConnection {
  firstVisitAt: string | null;
  lastLeadAt: string | null;
  /** All keys of the page, newest first. */
  keys: Tables<"api_keys">[];
}

/** What has arrived from a page so far. Admins only: clients never read keys (RLS). */
export async function getConnection(siteId: string): Promise<SiteConnection> {
  const supabase = await createClient();
  const [visit, lead, keys] = await Promise.all([
    supabase.from("page_events").select("created_at").eq("site_id", siteId).order("created_at").limit(1),
    // Test leads count here, that is what they are for.
    supabase
      .from("leads")
      .select("created_at")
      .eq("site_id", siteId)
      .order("created_at", { ascending: false })
      .limit(1),
    supabase.from("api_keys").select("*").eq("site_id", siteId).order("created_at", { ascending: false }),
  ]);
  if (visit.error) throw visit.error;
  if (lead.error) throw lead.error;
  if (keys.error) throw keys.error;
  return {
    firstVisitAt: visit.data[0]?.created_at ?? null,
    lastLeadAt: lead.data[0]?.created_at ?? null,
    keys: keys.data,
  };
}

export const hasActiveKey = (c: SiteConnection) => c.keys.some((k) => !k.revoked_at);

/** The live check. The page itself is only fetched while no visit has proven the code yet. */
export async function checkConnection(
  site: Pick<TrackingSite, "site_id" | "domains" | "path">,
  { firstVisitAt, lastLeadAt }: SiteConnection,
): Promise<ConnectionState> {
  const code = firstVisitAt
    ? null
    : await checkCode(site, {
        fetch,
        resolve: async (host) => (await lookup(host, { all: true })).map((a) => a.address),
      });
  return { code, firstVisitAt, lastLeadAt };
}
