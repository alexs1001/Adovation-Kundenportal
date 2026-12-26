import { WebsiteView } from "@/components/page-performance/website-view";
import { Card, Page, PageHeader } from "@/components/ui";
import { pageTitle } from "@/lib/brand";
import { listTrackingSites } from "@/lib/tracking/queries";
import { readPerfParams } from "@/lib/tracking/search-params";
import { NewSiteForm } from "../../../campaign-forms";
import { loadClient } from "../../../load-client";
import { SiteList } from "../../../site-list";
import { Booked, ClientTabs } from "../client-tabs";

export const metadata = { title: pageTitle("Website") };

export default async function ClientWebsitePage({
  params,
  searchParams,
}: PageProps<"/admin/clients/[id]/website">) {
  const { id } = await params;
  const client = await loadClient(id);
  const sites = await listTrackingSites(id, "website");
  const { range, siteId } = readPerfParams(
    await searchParams,
    sites.map((s) => s.id),
  );

  return (
    <Page>
      <PageHeader back={{ href: "/admin", label: "Kunden" }} title={client.name} />
      <ClientTabs clientId={id} active="website" />
      <Booked clientId={id} booked={client.show_website} />
      {sites.length === 0 ? (
        <Card
          title="Website anbinden"
          description="Für die allgemeine Website des Kunden, unabhängig von Kampagnen. Zum Zählen der Besucher genügt eine Zeile Code, das Kontaktformular lässt sich zusätzlich anbinden."
        >
          <NewSiteForm clientId={id} campaignId={null} />
        </Card>
      ) : (
        <>
          <Card
            title={sites.length === 1 ? "Website" : "Websites"}
            description="Landingpages von Kampagnen zählen hier nicht mit, auch wenn sie unter derselben Adresse liegen."
          >
            <div className="space-y-4">
              <SiteList sites={sites} />
              <details className="text-sm">
                <summary className="text-muted hover:text-ink w-fit cursor-pointer font-medium select-none">
                  Weitere Website anbinden
                </summary>
                <div className="mt-4">
                  <NewSiteForm clientId={id} campaignId={null} />
                </div>
              </details>
            </div>
          </Card>
          <WebsiteView
            clientId={id}
            sites={sites}
            range={range}
            siteId={siteId}
            basePath={`/admin/clients/${id}/website`}
          />
        </>
      )}
    </Page>
  );
}
