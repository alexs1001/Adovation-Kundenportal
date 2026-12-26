import { CampaignList } from "@/components/campaign-list";
import { Card, EmptyState, Page, PageHeader } from "@/components/ui";
import { pageTitle } from "@/lib/brand";
import { campaignResults, listCampaigns } from "@/lib/campaigns";
import { NewCampaignForm } from "../../../campaign-forms";
import { loadClient } from "../../../load-client";
import { Booked, ClientTabs } from "../client-tabs";

export const metadata = { title: pageTitle("Kampagnen") };

export default async function ClientCampaignsPage({ params }: PageProps<"/admin/clients/[id]/campaigns">) {
  const { id } = await params;
  const client = await loadClient(id);
  const campaigns = await listCampaigns(id);
  const results = await campaignResults(id, campaigns);

  return (
    <Page>
      <PageHeader back={{ href: "/admin", label: "Kunden" }} title={client.name} />
      <ClientTabs clientId={id} active="campaigns" />
      <Booked clientId={id} booked={client.show_campaigns} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {campaigns.length === 0 ? (
          <EmptyState title="Noch keine Kampagne" icon="campaign">
            Eine Kampagne bündelt die Landingpages für ein Angebot, z. B. „Keller abdichten“. Geben Sie ihr
            einen Namen, danach binden Sie die Landingpage an.
          </EmptyState>
        ) : (
          <CampaignList campaigns={campaigns} results={results} basePath={`/admin/clients/${id}/campaigns`} />
        )}
        <Card title="Neue Kampagne">
          <NewCampaignForm clientId={id} />
        </Card>
      </div>
    </Page>
  );
}
