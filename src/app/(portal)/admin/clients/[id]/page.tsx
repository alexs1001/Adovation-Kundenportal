import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatTiles } from "@/components/stat-tiles";
import { Icon } from "@/components/icons";
import {
  Card,
  dangerButton,
  inputClass,
  Page,
  PageHeader,
  Pill,
  secondaryButton,
  selectClass,
  surface,
  FormError,
} from "@/components/ui";
import { listPortalUsers } from "@/lib/admin-queries";
import { requireAdmin } from "@/lib/auth";
import { parseFieldConfig } from "@/lib/field-config";
import { formatDate } from "@/lib/format";
import { getLeadStats } from "@/lib/leads/queries";
import { createClient } from "@/lib/supabase/server";
import { listTrackingSites } from "@/lib/tracking/queries";
import { deleteClientAction, deleteClientLeadsAction, updateClientAction } from "../../actions";
import { assignApiKeyAction, revokeApiKeyAction } from "../../campaign-actions";
import { ClientForm } from "../../client-form";
import { InviteForm } from "../../invite-form";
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

const countText = (n: number, one: string, many: string) =>
  n === 0 ? `Noch keine ${one}` : `${n} ${n === 1 ? one : many}`;

export default async function ClientDetailPage({ params, searchParams }: PageProps<"/admin/clients/[id]">) {
  const { id } = await params;
  const { purge, remove, zugang } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const session = await requireAdmin();
  const supabase = await createClient();

  const [{ data: client }, { data: keys }, stats, users, sites, { data: chat }] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("api_keys")
      .select("*")
      .eq("client_id", id)
      .is("site_id", null)
      .is("revoked_at", null)
      .order("created_at", { ascending: false }),
    getLeadStats(id),
    listPortalUsers({ clientId: id }),
    listTrackingSites(id),
    supabase.from("chat_channels").select("id").eq("client_id", id).eq("is_default", true).maybeSingle(),
  ]);
  if (!client) notFound();
  const back = `/admin/clients/${id}`;
  const looseKeys = keys ?? [];
  const landingPages = sites.filter((s) => s.kind === "landing_page").length;
  const websites = sites.length - landingPages;

  return (
    <Page>
      <PageHeader
        back={{ href: "/admin", label: "Kunden" }}
        title={client.name}
        badge={<Pill tone={client.active ? "ok" : "neutral"}>{client.active ? "Aktiv" : "Pausiert"}</Pill>}
        actions={
          <>
            <Link href={chat ? `/chat/${chat.id}` : "/chat"} className={secondaryButton}>
              <Icon name="chat" className="size-4" /> Chat
            </Link>
            <Link href={`/leads?client=${id}&status=all`} className={secondaryButton}>
              Leads ansehen <Icon name="chevron" className="size-4" />
            </Link>
          </>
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
            title="Kampagnen und Website"
            description="Hier binden Sie Seiten an und sehen, wie sie laufen."
          >
            <ul className="divide-line border-line divide-y overflow-hidden rounded-xl border">
              {(
                [
                  [
                    "campaigns",
                    "campaign",
                    "Kampagnen",
                    client.show_campaigns,
                    countText(landingPages, "Landingpage", "Landingpages"),
                  ],
                  [
                    "website",
                    "website",
                    "Website",
                    client.show_website,
                    countText(websites, "Website", "Websites"),
                  ],
                ] as const
              ).map(([path, icon, label, booked, count]) => (
                <li
                  key={path}
                  className="hover:bg-subtle group relative flex items-center gap-3 px-4 py-3 transition-colors"
                >
                  <Icon name={icon} className="text-muted size-5" />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/admin/clients/${id}/${path}`}
                      className="text-sm font-medium after:absolute after:inset-0"
                    >
                      {label}
                    </Link>
                    <p className="text-muted text-xs leading-5">
                      {count} · {booked ? "für den Kunden sichtbar" : "nur für Sie sichtbar"}
                    </p>
                  </div>
                  <Icon
                    name="chevron"
                    className="text-muted size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </li>
              ))}
            </ul>
          </Card>

          {looseKeys.length > 0 && (
            <Card
              title="Schlüssel ohne Seite"
              description="Diese älteren Schlüssel liefern weiter Leads, gehören aber noch zu keiner Landingpage oder Website. Ordnen Sie sie zu, damit neue Leads dort mitzählen."
            >
              <ul className="space-y-4">
                {looseKeys.map((k) => (
                  <li key={k.id} className="bg-subtle space-y-3 rounded-xl p-4">
                    <div>
                      <p className="truncate text-sm font-medium">{k.label || "Ohne Namen"}</p>
                      <p className="text-muted truncate text-xs">
                        {k.last_used_at ? `Letzter Lead am ${formatDate(k.last_used_at)}` : "Noch kein Lead"}
                        {" · "}
                        <code className="font-mono">{k.key_prefix}…</code>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {sites.length > 0 && (
                        <form action={assignApiKeyAction} className="flex min-w-0 flex-1 gap-2">
                          <input type="hidden" name="keyId" value={k.id} />
                          <input type="hidden" name="clientId" value={id} />
                          <select
                            name="siteId"
                            aria-label="Seite"
                            className={`min-w-0 flex-1 ${selectClass}`}
                          >
                            {sites.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label || s.site_id}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className={secondaryButton}>
                            Zuordnen
                          </button>
                        </form>
                      )}
                      <form action={revokeApiKeyAction}>
                        <input type="hidden" name="keyId" value={k.id} />
                        <input type="hidden" name="clientId" value={id} />
                        <button type="submit" className="text-muted hover:text-bad text-xs">
                          Sperren
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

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
                Zusammenarbeit endet. Der Kunde selbst, seine Zugänge, Kampagnen und Seiten bleiben bestehen.
                Das lässt sich nicht rückgängig machen.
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
                Portal: alle Leads mit Notizen und Verlauf, alle Zugänge der Mitarbeiter des Kunden, alle
                Kampagnen und Seiten mit ihren Besuchszahlen. Landingpages dieses Kunden können danach keine
                Leads mehr schicken. Das lässt sich nicht rückgängig machen.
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
                <FormError>{REMOVE_MESSAGES[remove]}</FormError>
              )}
            </div>
          </details>
        </div>
      </div>
    </Page>
  );
}
