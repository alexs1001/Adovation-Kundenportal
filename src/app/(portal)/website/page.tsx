import { WebsiteView } from "@/components/page-performance/website-view";
import { EmptyState, Page, PageHeader } from "@/components/ui";
import { requireArea } from "@/lib/area";
import { pageTitle } from "@/lib/brand";
import { listTrackingSites } from "@/lib/tracking/queries";
import { readPerfParams } from "@/lib/tracking/search-params";

export const metadata = { title: pageTitle("Website") };

/** Website of the logged-in client. Admins use the pages of the client. */
export default async function WebsitePage({ searchParams }: PageProps<"/website">) {
  const clientId = await requireArea("website");
  const sites = await listTrackingSites(clientId, "website");
  const { range, siteId } = readPerfParams(
    await searchParams,
    sites.map((s) => s.id),
  );

  return (
    <Page>
      <div data-tour="website">
        <PageHeader
          title="Website"
          subtitle="Wer Ihre Website besucht und was dort angesehen wird, ohne die Landingpages Ihrer Kampagnen."
        />
      </div>
      {sites.length === 0 ? (
        <EmptyState title="Wird gerade eingerichtet" icon="website">
          Sobald Adovation Ihre Website angebunden hat, erscheinen hier die Zahlen.
        </EmptyState>
      ) : (
        <WebsiteView clientId={clientId} sites={sites} range={range} siteId={siteId} basePath="/website" />
      )}
    </Page>
  );
}
