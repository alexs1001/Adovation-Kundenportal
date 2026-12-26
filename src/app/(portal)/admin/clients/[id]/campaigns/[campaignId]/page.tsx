import { notFound } from "next/navigation";
import { CampaignPill } from "@/components/campaign-list";
import { PerformanceView } from "@/components/page-performance/performance-view";
import { Card, Page, PageHeader } from "@/components/ui";
import { pageTitle } from "@/lib/brand";
import { getCampaign } from "@/lib/campaigns";
import { readPerfParams } from "@/lib/tracking/search-params";
import { CampaignSettings, NewSiteForm } from "../../../../campaign-forms";
import { loadClient } from "../../../../load-client";
import { SiteList } from "../../../../site-list";

export const metadata = { title: pageTitle("Kampagne") };

export default async function AdminCampaignPage({
  params,
  searchParams,
}: PageProps<"/admin/clients/[id]/campaigns/[campaignId]">) {
  const { id, campaignId } = await params;
  const client = await loadClient(id);
  const campaign = await getCampaign(id, campaignId);
  if (!campaign) notFound();
  const { sites } = campaign;
  const { range, siteId, compare } = readPerfParams(
    await searchParams,
    sites.map((s) => s.id),
  );

  return (
    <Page>
      <PageHeader
        back={{ href: `/admin/clients/${id}/campaigns`, label: "Kampagnen" }}
        title={campaign.name}
        badge={<CampaignPill campaign={campaign} />}
        subtitle={`Kampagne für ${client.name}`}
      />

      {sites.length === 0 ? (
        <Card
          title="Landingpage anbinden"
          description="Name und Adresse genügen. Danach bekommen Sie eine fertige Anleitung für Claude und sehen live, ob alles ankommt."
        >
          <NewSiteForm clientId={id} campaignId={campaign.id} />
        </Card>
      ) : (
        <>
          <Card
            title={sites.length === 1 ? "Landingpage" : "Landingpages"}
            description="Tippen Sie eine an, um sie einzurichten oder die Verbindung zu prüfen."
          >
            <div className="space-y-4">
              <SiteList sites={sites} />
              <details className="text-sm">
                <summary className="text-muted hover:text-ink w-fit cursor-pointer font-medium select-none">
                  Weitere Landingpage anbinden
                </summary>
                <div className="mt-4">
                  <NewSiteForm clientId={id} campaignId={campaign.id} />
                </div>
              </details>
            </div>
          </Card>
          <PerformanceView
            clientId={id}
            sites={sites}
            range={range}
            siteId={siteId}
            compare={compare}
            basePath={`/admin/clients/${id}/campaigns/${campaign.id}`}
          />
        </>
      )}

      <Card title="Einstellungen der Kampagne">
        <CampaignSettings campaign={campaign} empty={sites.length === 0} />
      </Card>
    </Page>
  );
}
