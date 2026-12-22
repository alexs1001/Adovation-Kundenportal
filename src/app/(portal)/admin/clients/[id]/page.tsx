import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SnippetBox } from "@/components/page-performance/snippet-box";
import { StatTiles } from "@/components/stat-tiles";
import { Icon } from "@/components/icons";
import { Card, dangerButton, inputClass, PageHeader, Pill, secondaryButton, surface } from "@/components/ui";
import { listPortalUsers } from "@/lib/admin-queries";
import { requireAdmin } from "@/lib/auth";
import { parseFieldConfig } from "@/lib/field-config";
import { formatDate } from "@/lib/format";
import { getLeadStats } from "@/lib/leads/queries";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { listTrackingSites } from "@/lib/tracking/queries";
import {
  deleteClientAction,
  deleteClientLeadsAction,
  revokeApiKeyAction,
  updateClientAction,
} from "../../actions";
import { ApiKeyForm } from "../../api-key-form";
import { ClientForm } from "../../client-form";
import { InviteForm } from "../../invite-form";
import { NewTrackingSiteForm, TrackingSiteSettings } from "../../tracking-sites";
import { UsersList } from "../../users-list";
import { ClientTabs } from "./client-tabs";

export const metadata = { title: pageTitle("Kunde") };

const PURGE_MESSAGES: Record<string, string> = {
  confirm: "Die Bestätigung stimmt nicht. Bitte genau wie angezeigt eingeben.",
  failed: "Löschen fehlgeschlagen.",
  done: "Alle Leads dieses Kunden wurden gelöscht.",
};

const REMOVE_MESSAGES: Record<string, string> = {
  confirm: "Die Bestätigung stimmt nicht. Bitte genau wie angezeigt eingeben.",
  failed: "Der Kunde konnte nicht vollständig gelöscht werden. Bitte erneut versuchen.",
};

export default async function ClientDetailPage({ params, searchParams }: PageProps<"/admin/clients/[id]">) {
  const { id } = await params;
  const { purge, remove, zugang } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const session = await requireAdmin();
  const supabase = await createClient();

  const [{ data: client }, { data: keys }, stats, users, sites] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).maybeSingle(),
    supabase.from("api_keys").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    getLeadStats(id),
    listPortalUsers({ clientId: id }),
    listTrackingSites(id),
  ]);
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  if (!client) notFound();
  const back = `/admin/clients/${id}`;
  const activeKeys = (keys ?? []).filter((k) => !k.revoked_at);
  const revokedKeys = (keys ?? []).filter((k) => k.revoked_at);

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/admin", label: "Kunden" }}
        title={client.name}
        badge={<Pill tone={client.active ? "ok" : "neutral"}>{client.active ? "Aktiv" : "Pausiert"}</Pill>}
        actions={
          <Link href={`/leads?client=${id}&status=all`} className={secondaryButton}>
            Leads ansehen <Icon name="chevron" className="size-4" />
          </Link>
        }
      />

      <ClientTabs clientId={id} active="overview" />

      <StatTiles stats={stats[0]} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <ClientForm
          action={updateClientAction}
          submitLabel="Änderungen speichern"
          initial={{ ...client, field_config: parseFieldConfig(client.field_config) }}
        />

        <div className="space-y-6">
          <Card
            title="Verbindung zur Landingpage"
            description="Jede Landingpage des Kunden bekommt einen eigenen Schlüssel. Damit schickt sie neue Leads automatisch hierher. Wird eine Landingpage abgeschaltet, sperren Sie ihren Schlüssel."
          >
            <div className="space-y-5">
              {activeKeys.length === 0 ? (
                <p className="text-muted bg-subtle rounded-2xl px-4 py-3 text-sm">
                  Noch keine Landingpage verbunden.
                </p>
              ) : (
                <ul className="divide-line bg-subtle divide-y overflow-hidden rounded-2xl">
                  {activeKeys.map((k) => (
                    <li key={k.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span aria-hidden className="bg-ok size-2 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{k.label || "Landingpage ohne Namen"}</p>
                        <p className="text-muted truncate text-xs">
                          {k.last_used_at
                            ? `Letzter Lead am ${formatDate(k.last_used_at)}`
                            : `Eingerichtet am ${formatDate(k.created_at)}, noch kein Lead`}
                          {" · "}
                          <code className="font-mono">{k.key_prefix}…</code>
                        </p>
                      </div>
                      <form action={revokeApiKeyAction}>
                        <input type="hidden" name="keyId" value={k.id} />
                        <input type="hidden" name="clientId" value={id} />
                        <button type="submit" className="text-muted hover:text-bad text-xs">
                          Sperren
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              <ApiKeyForm clientId={id} />
              {revokedKeys.length > 0 && (
                <details>
                  <summary className="text-muted hover:text-ink cursor-pointer text-sm select-none">
                    Gesperrte Schlüssel ({revokedKeys.length})
                  </summary>
                  <ul className="mt-2 space-y-1">
                    {revokedKeys.map((k) => (
                      <li key={k.id} className="text-muted text-xs">
                        {k.label || "Ohne Namen"} · <code className="font-mono">{k.key_prefix}…</code> ·
                        gesperrt am {formatDate(k.revoked_at!)}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </Card>

          <Card
            title="Seiten-Tracking"
            description={
              <>
                Misst, wie gut die Landingpages des Kunden konvertieren (Reiter „Page-Performance“). Ohne
                Cookies, ohne IP-Adressen. Das Snippet kommt auf jeder Seite des Funnels in den{" "}
                <code>&lt;head&gt;</code>.
              </>
            }
          >
            <div className="space-y-5">
              {sites.length === 0 ? (
                <p className="text-muted bg-subtle rounded-2xl px-4 py-3 text-sm">
                  Noch keine Seite eingerichtet.
                </p>
              ) : (
                <ul className="space-y-4">
                  {sites.map((site) => (
                    <li key={site.id} className="border-line space-y-2 rounded-2xl border p-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span
                          aria-hidden
                          className={`size-2 shrink-0 rounded-full ${site.domains.length > 0 ? "bg-ok" : "bg-warn"}`}
                        />
                        <p className="text-sm font-medium">{site.label || "Seite ohne Namen"}</p>
                        <p className="text-muted text-xs">
                          {site.domains.length > 0
                            ? site.domains.join(", ")
                            : "Noch keine Domain eingetragen, es wird nichts gezählt"}
                        </p>
                      </div>
                      <SnippetBox appUrl={appUrl} siteId={site.site_id} />
                      <TrackingSiteSettings site={site} />
                    </li>
                  ))}
                </ul>
              )}
              <NewTrackingSiteForm clientId={id} />
            </div>
          </Card>

          <Card
            title="Zugänge für den Kunden"
            description="Mitarbeiter des Kunden, die sich im Portal anmelden und ihre Leads bearbeiten können. Sie sehen nur die Leads dieses Kunden."
          >
            <div className="space-y-4">
              <UsersList users={users} back={back} currentUserId={session.userId} notice={zugang} />
              <InviteForm clientId={id} role="client" />
            </div>
          </Card>

          <details className={`${surface} p-5 sm:p-6`} open={Boolean(purge)}>
            <summary className="text-muted hover:text-bad cursor-pointer text-sm font-medium select-none">
              Alle Leads dieses Kunden löschen …
            </summary>
            <div className="mt-4 space-y-3">
              <p className="text-muted text-sm leading-6">
                Löscht alle Leads dieses Kunden mit Notizen und Verlauf endgültig, z. B. wenn die
                Zusammenarbeit endet. Der Kunde selbst, seine Zugänge und die Landingpage-Verbindungen bleiben
                bestehen. Das lässt sich nicht rückgängig machen.
              </p>
              <form action={deleteClientLeadsAction} className="space-y-2">
                <input type="hidden" name="clientId" value={id} />
                <label className="block text-sm">
                  Zur Bestätigung <strong className="font-mono font-medium">{client.slug}</strong> eingeben:
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    name="confirmation"
                    autoComplete="off"
                    aria-label="Bestätigung"
                    placeholder={client.slug}
                    className={`font-mono text-sm sm:flex-1 ${inputClass}`}
                  />
                  <button type="submit" className={dangerButton}>
                    Endgültig löschen
                  </button>
                </div>
              </form>
              {typeof purge === "string" && PURGE_MESSAGES[purge] && (
                <p className={`text-sm ${purge === "done" ? "text-ok" : "text-bad"}`}>
                  {PURGE_MESSAGES[purge]}
                </p>
              )}
            </div>
          </details>

          <details className={`${surface} p-5 sm:p-6`} open={Boolean(remove)}>
            <summary className="text-muted hover:text-bad cursor-pointer text-sm font-medium select-none">
              Kunden löschen …
            </summary>
            <div className="mt-4 space-y-3">
              <p className="text-muted text-sm leading-6">
                Löscht <strong className="text-ink font-medium">{client.name}</strong> vollständig aus dem
                Portal: alle Leads mit Notizen und Verlauf, alle Zugänge der Mitarbeiter des Kunden und alle
                Verbindungen zur Landingpage. Landingpages dieses Kunden können danach keine Leads mehr
                schicken. Das lässt sich nicht rückgängig machen.
              </p>
              <p className="text-muted text-sm leading-6">
                Soll der Kunde nur vorübergehend ruhen, nehmen Sie oben stattdessen den Haken bei „Kunde ist
                aktiv“ heraus.
              </p>
              <form action={deleteClientAction} className="space-y-2">
                <input type="hidden" name="clientId" value={id} />
                <label className="block text-sm">
                  Zur Bestätigung <strong className="font-mono font-medium">{client.slug}</strong> eingeben:
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    name="confirmation"
                    autoComplete="off"
                    aria-label="Bestätigung Kunden löschen"
                    placeholder={client.slug}
                    className={`font-mono text-sm sm:flex-1 ${inputClass}`}
                  />
                  <button type="submit" className={dangerButton}>
                    Kunden endgültig löschen
                  </button>
                </div>
              </form>
              {typeof remove === "string" && REMOVE_MESSAGES[remove] && (
                <p className="text-bad text-sm">{REMOVE_MESSAGES[remove]}</p>
              )}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
