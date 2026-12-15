import Link from "next/link";
import { notFound } from "next/navigation";
import { StatTiles } from "@/components/stat-tiles";
import { listPortalUsers } from "@/lib/admin-queries";
import { requireAdmin } from "@/lib/auth";
import { parseFieldConfig } from "@/lib/field-config";
import { formatDate } from "@/lib/format";
import { getLeadStats } from "@/lib/leads/queries";
import { createClient } from "@/lib/supabase/server";
import { deleteClientLeadsAction, revokeApiKeyAction, updateClientAction } from "../../actions";
import { ApiKeyForm } from "../../api-key-form";
import { ClientForm } from "../../client-form";
import { InviteForm } from "../../invite-form";
import { UsersList } from "../../users-list";

export const metadata = { title: "Kunde · Adovation Kundenportal" };

const PURGE_MESSAGES: Record<string, string> = {
  confirm: "Bitte zur Bestätigung das Kürzel des Kunden eingeben.",
  failed: "Löschen fehlgeschlagen.",
  done: "Alle Leads dieses Kunden wurden gelöscht.",
};

export default async function ClientDetailPage({ params, searchParams }: PageProps<"/admin/clients/[id]">) {
  const { id } = await params;
  const { purge } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const session = await requireAdmin();
  const supabase = await createClient();

  const [{ data: client }, { data: keys }, stats, users] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).maybeSingle(),
    supabase.from("api_keys").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    getLeadStats(id),
    listPortalUsers({ clientId: id }),
  ]);
  if (!client) notFound();
  const back = `/admin/clients/${id}`;

  return (
    <div className="space-y-10">
      <div>
        <Link href="/admin" className="text-muted text-sm hover:underline">
          ← Kunden
        </Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{client.name}</h1>
          <Link href={`/leads?client=${id}&status=all`} className="text-sm font-medium hover:underline">
            Leads ansehen →
          </Link>
        </div>
      </div>

      <StatTiles stats={stats[0]} showValue />

      <section className="max-w-2xl space-y-3">
        <h2 className="text-lg font-semibold">Stammdaten</h2>
        <ClientForm
          action={updateClientAction}
          submitLabel="Speichern"
          initial={{ ...client, field_config: parseFieldConfig(client.field_config) }}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">API-Schlüssel der Landingpages</h2>
        <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-100">
          {(keys ?? []).map((k) => (
            <li key={k.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <code className="font-mono text-xs">{k.key_prefix}…</code>
              <span className="min-w-0 flex-1 truncate">{k.label || "Ohne Bezeichnung"}</span>
              <span className="text-muted text-xs">
                {k.revoked_at
                  ? `widerrufen am ${formatDate(k.revoked_at)}`
                  : k.last_used_at
                    ? `zuletzt genutzt ${formatDate(k.last_used_at)}`
                    : `erstellt ${formatDate(k.created_at)}`}
              </span>
              {!k.revoked_at && (
                <form action={revokeApiKeyAction}>
                  <input type="hidden" name="keyId" value={k.id} />
                  <input type="hidden" name="clientId" value={id} />
                  <button type="submit" className="text-xs text-red-600 hover:underline">
                    Widerrufen
                  </button>
                </form>
              )}
            </li>
          ))}
          {(keys ?? []).length === 0 && (
            <li className="text-muted px-4 py-3 text-sm">Noch kein Schlüssel.</li>
          )}
        </ul>
        <ApiKeyForm clientId={id} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Zugänge</h2>
        <UsersList users={users} back={back} currentUserId={session.userId} />
        <InviteForm clientId={id} role="client" />
      </section>

      <section className="max-w-2xl space-y-3 rounded-2xl border border-red-200 p-4">
        <h2 className="text-sm font-semibold text-red-700">Alle Leads dieses Kunden löschen</h2>
        <p className="text-muted text-sm">
          Löscht alle Leads mit Verlauf endgültig (Löschkonzept). Kunde, Zugänge und Schlüssel bleiben
          bestehen. Zur Bestätigung das Kürzel <code>{client.slug}</code> eingeben.
        </p>
        <form action={deleteClientLeadsAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="clientId" value={id} />
          <input
            name="confirmation"
            autoComplete="off"
            placeholder={client.slug}
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 font-mono text-sm"
          />
          <button type="submit" className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white">
            Endgültig löschen
          </button>
        </form>
        {typeof purge === "string" && PURGE_MESSAGES[purge] && (
          <p className={`text-sm ${purge === "done" ? "text-emerald-700" : "text-red-600"}`}>
            {PURGE_MESSAGES[purge]}
          </p>
        )}
      </section>
    </div>
  );
}
