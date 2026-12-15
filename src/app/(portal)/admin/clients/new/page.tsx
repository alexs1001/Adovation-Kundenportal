import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClientAction } from "../../actions";
import { ClientForm } from "../../client-form";

export const metadata = { title: "Neuer Kunde · Adovation Kundenportal" };

export default async function NewClientPage() {
  await requireAdmin();
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/admin" className="text-muted text-sm hover:underline">
          ← Kunden
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Neuer Kunde</h1>
      </div>
      <ClientForm action={createClientAction} submitLabel="Kunde anlegen" />
    </div>
  );
}
