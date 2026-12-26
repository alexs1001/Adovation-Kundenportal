import Link from "next/link";
import { Icon } from "@/components/icons";
import { Pill } from "@/components/ui";
import { getConnection } from "@/lib/tracking/connection";
import type { TrackingSite } from "@/lib/tracking/queries";
import { siteUrl } from "@/lib/tracking/sites";

/** Pages of a campaign or the websites of a client, with the state of their connection. */
export async function SiteList({ sites }: { sites: TrackingSite[] }) {
  const connections = await Promise.all(sites.map((s) => getConnection(s.id)));
  return (
    <ul className="divide-line border-line divide-y overflow-hidden rounded-xl border">
      {sites.map((site, i) => {
        const { firstVisitAt, lastLeadAt } = connections[i]!;
        const missing = [
          !firstVisitAt && "Besuche",
          !lastLeadAt && site.kind !== "website" && "Leads",
        ].filter(Boolean);
        return (
          <li
            key={site.id}
            className="hover:bg-subtle group relative flex items-center gap-3 px-4 py-3 transition-colors"
          >
            <div className="min-w-0 flex-1">
              <Link
                href={`/admin/clients/${site.client_id}/sites/${site.id}`}
                className="block truncate text-sm font-medium after:absolute after:inset-0"
              >
                {site.label || "Ohne Namen"}
              </Link>
              <p className="text-muted truncate text-xs leading-5">
                {siteUrl(site)?.replace("https://", "") ?? "Noch keine Adresse"}
              </p>
            </div>
            <Pill tone={missing.length === 0 ? "ok" : "warn"}>
              {missing.length === 0 ? "Angebunden" : `Noch keine ${missing.join(" und ")}`}
            </Pill>
            <Icon
              name="chevron"
              className="text-muted size-4 transition-transform group-hover:translate-x-0.5"
            />
          </li>
        );
      })}
    </ul>
  );
}
