import { Page, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { listClients } from "@/lib/leads/queries";
import { MessageForm } from "./message-form";

export const metadata = { title: pageTitle("Neue Ankündigung") };

export default async function NewMessagePage() {
  await requireAdmin();
  const clients = await listClients();
  return (
    <Page className="max-w-3xl space-y-6">
      <PageHeader
        back={{ href: "/admin/messages", label: "Ankündigungen" }}
        title="Neue Ankündigung"
        subtitle="Vor dem Verschicken sehen Sie eine Vorschau, genau wie beim Kunden."
      />
      <MessageForm clients={clients.map(({ id, name, active }) => ({ id, name, active }))} />
    </Page>
  );
}
