import { BackLink } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClientAction } from "../../actions";
import { ClientForm } from "../../client-form";

export const metadata = { title: "Neuer Kunde · Adovation Kundenportal" };

export default async function NewClientPage() {
  await requireAdmin();
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <BackLink href="/admin">Kunden</BackLink>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Neuer Kunde</h1>
        <p className="text-muted mt-1 text-sm">
          Nach dem Anlegen können Sie die Landingpage verbinden und Zugänge für den Kunden einrichten.
        </p>
      </div>
      <ClientForm action={createClientAction} submitLabel="Kunde anlegen" />
    </div>
  );
}
