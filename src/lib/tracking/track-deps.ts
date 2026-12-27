import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TrackDeps, TrackSite } from "./track";

const SITE_CACHE_MS = 60_000;

// Per server instance. Keeps the database load per event to rate limit + insert.
const siteCache = new Map<string, { site: TrackSite | null; until: number }>();
let saltCache: { salt: string; day: string } | null = null;
const berlinDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });

/** Production wiring for handleTrack: Supabase with the service role. */
export function createTrackDeps(): TrackDeps {
  const db = createAdminClient();

  return {
    async findSite(siteId) {
      const now = Date.now();
      const cached = siteCache.get(siteId);
      if (cached && cached.until > now) return cached.site;
      const { data, error } = await db
        .from("tracking_sites")
        .select("id, client_id, kind, domains, clients!inner(active)")
        .eq("site_id", siteId)
        .maybeSingle();
      if (error) throw error;
      let site: TrackSite | null = null;
      if (data?.clients.active) {
        site = { id: data.id, domains: data.domains, landingPages: [] };
        if (data.kind === "website") {
          const { data: pages, error: pagesError } = await db
            .from("tracking_sites")
            .select("id, site_id, path, domains")
            .eq("client_id", data.client_id)
            .eq("kind", "landing_page")
            .neq("path", "/");
          if (pagesError) throw pagesError;
          site.landingPages = pages.map((p) => ({
            id: p.id,
            siteId: p.site_id,
            path: p.path,
            domains: p.domains,
          }));
        }
      }
      if (siteCache.size > 1000) siteCache.clear();
      siteCache.set(siteId, { site, until: now + SITE_CACHE_MS });
      return site;
    },

    async isKnownHost(host) {
      const { data, error } = await db
        .from("tracking_sites")
        .select("id")
        .overlaps("domains", [host, `www.${host}`])
        .limit(1);
      if (error) throw error;
      return data.length > 0;
    },

    async dailySalt() {
      // Cached for the current Berlin day; the database creates and destroys the salts.
      const day = berlinDay.format(new Date());
      if (saltCache?.day === day) return saltCache.salt;
      const { data, error } = await db.rpc("tracking_daily_salt");
      if (error) throw error;
      saltCache = { salt: data, day };
      return data;
    },

    async hitRateLimit(key, limit, windowSeconds) {
      const { data, error } = await db.rpc("hit_rate_limit", {
        p_key: key,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      });
      if (error) throw error;
      return data;
    },

    async insertEvent(event) {
      // client_id is filled in by a trigger from the site.
      const { error } = await db.from("page_events").insert(event);
      if (error) throw error;
    },

    log(event, data) {
      console.info(JSON.stringify({ event, ...data }));
    },
  };
}
