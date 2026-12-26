import { notFound } from "next/navigation";
import { CampaignPill } from "@/components/campaign-list";
import { PerformanceView } from "@/components/page-performance/performance-view";
import { EmptyState, Page, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/area";
import { pageTitle } from "@/lib/brand";
import { getCampaign } from "@/lib/campaigns";
import { formatDate } from "@/lib/format";
import { readPerfParams } from "@/lib/tracking/search-params";

export const metadata = { title: pageTitle("Kampagne") };

export default async function CampaignPage({ params, searchParams }: PageProps<"/campaigns/[campaignId]">) {
  const { campaignId } = await params;
  const clientId = await requireArea("campaigns");
  const campaign = await getCampaign(clientId, campaignId);
  if (!campaign) notFound();
  const { range, siteId, compare } = readPerfParams(
    await searchParams,
    campaign.sites.map((s) => s.id),
  );

  return (
    <Page>
      <PageHeader
        back={{ href: "/campaigns", label: "Kampagnen" }}
        title={campaign.name}
        badge={<CampaignPill campaign={campaign} />}
        subtitle={
          campaign.ended_at
            ? `Beendet am ${formatDate(campaign.ended_at)}`
            : "Besucher, Anfragen und Aufträge dieser Kampagne."
        }
      />
      {campaign.sites.length === 0 ? (
        <EmptyState title="Wird gerade eingerichtet" icon="campaign">
          Sobald die Landingpage angebunden ist, erscheinen hier die Zahlen.
        </EmptyState>
      ) : (
        <PerformanceView
          clientId={clientId}
          sites={campaign.sites}
          range={range}
          siteId={siteId}
          compare={compare}
          basePath={`/campaigns/${campaign.id}`}
        />
      )}
    </Page>
  );
}
