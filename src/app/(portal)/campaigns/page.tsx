import { CampaignList } from "@/components/campaign-list";
import { EmptyState, Page, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/area";
import { pageTitle } from "@/lib/brand";
import { campaignResults, listCampaigns } from "@/lib/campaigns";

export const metadata = { title: pageTitle("Kampagnen") };

/** Campaigns of the logged-in client. Admins use the pages of the client. */
export default async function CampaignsPage() {
  const clientId = await requireArea("campaigns");
  const campaigns = await listCampaigns(clientId);
  const results = await campaignResults(clientId, campaigns);

  return (
    <Page>
      <PageHeader title="Kampagnen" subtitle="Was Ihre Werbung bringt, je Kampagne." />
      <div data-tour="campaigns">
        {campaigns.length === 0 ? (
          <EmptyState title="Noch keine Kampagne" icon="campaign">
            Adovation richtet Ihre erste Kampagne ein. Danach sehen Sie hier Besucher, Anfragen und Aufträge.
          </EmptyState>
        ) : (
          <CampaignList campaigns={campaigns} results={results} basePath="/campaigns" />
        )}
      </div>
    </Page>
  );
}
