import { pageTitle } from "@/lib/brand";
import { Page, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClientAction } from "../../actions";
import { ClientForm } from "../../client-form";

export const metadata = { title: pageTitle("Neuer Kunde") };

export default async function NewClientPage() {
  await requireAdmin();
  return (
    <Page className="max-w-3xl space-y-6">
      <PageHeader
        back={{ href: "/admin", label: "Kunden" }}
        title="Neuer Kunde"
        subtitle="Nach dem Anlegen legen Sie Kampagnen an, binden Seiten an und laden den Kunden ein."
      />
      <ClientForm action={createClientAction} submitLabel="Kunde anlegen" />
    </Page>
  );
}
