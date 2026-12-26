import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { SnippetBox } from "@/components/page-performance/snippet-box";
import { Card, Page, PageHeader, Pill, textLink } from "@/components/ui";
import { pageTitle } from "@/lib/brand";
import { listCampaigns } from "@/lib/campaigns";
import { publicEnv } from "@/lib/env";
import { parseFieldConfig } from "@/lib/field-config";
import { formatDate } from "@/lib/format";
import { connectInstructions } from "@/lib/tracking/connect";
import { getConnection, hasActiveKey } from "@/lib/tracking/connection";
import { listTrackingSites } from "@/lib/tracking/queries";
import { siteUrl } from "@/lib/tracking/sites";
import { ApiKeyForm } from "../../../../api-key-form";
import { revokeApiKeyAction } from "../../../../campaign-actions";
import { SiteSettings } from "../../../../campaign-forms";
import { loadClient } from "../../../../load-client";
import { LiveCheck } from "./live-check";

export const metadata = { title: pageTitle("Seite anbinden") };

/** Connects one landing page or website: instruction, key, live check. */
export default async function SitePage({ params }: PageProps<"/admin/clients/[id]/sites/[siteId]">) {
  const { id, siteId } = await params;
  const client = await loadClient(id);
  const site = (await listTrackingSites(id)).find((s) => s.id === siteId);
  if (!site) notFound();
  const [connection, campaigns] = await Promise.all([getConnection(site.id), listCampaigns(id)]);

  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  const landing = site.kind === "landing_page";
  const campaign = campaigns.find((c) => c.id === site.campaign_id) ?? null;
  const url = siteUrl(site);
  const activeKeys = connection.keys.filter((k) => !k.revoked_at);
  const revokedKeys = connection.keys.filter((k) => k.revoked_at);
  const hasKey = hasActiveKey(connection);
  const connected = connection.firstVisitAt !== null && (!landing || connection.lastLeadAt !== null);
  const instructions = connectInstructions({
    appUrl,
    site,
    campaign: campaign?.name ?? null,
    fields: parseFieldConfig(client.field_config),
  });

  return (
    <Page>
      <PageHeader
        back={
          campaign
            ? { href: `/admin/clients/${id}/campaigns/${campaign.id}`, label: campaign.name }
            : { href: `/admin/clients/${id}/website`, label: "Website" }
        }
        title={site.label || "Ohne Namen"}
        badge={
          <Pill tone={connected ? "ok" : "warn"}>
            {connected ? "Angebunden" : "Noch nicht fertig angebunden"}
          </Pill>
        }
        subtitle={
          <>
            {landing ? "Landingpage" : "Website"} von {client.name}
            {url && (
              <>
                {" · "}
                <a href={url} target="_blank" rel="noopener noreferrer" className={textLink}>
                  {url.replace("https://", "")}
                </a>
              </>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Step
            number={1}
            title={landing ? "Anleitung an Claude geben" : "Eine Zeile Code einbauen"}
            description={
              landing
                ? "Öffnen Sie das Projekt der Landingpage in Claude und fügen Sie diese Anleitung ein. Sie enthält alles für Leads und Besucherzählung."
                : "Diese Zeile gehört auf jede Seite der Website in den <head>. Mehr braucht es nicht, um Besucher zu zählen."
            }
          >
            <div className="space-y-4">
              {!landing && <SnippetBox appUrl={appUrl} siteId={site.site_id} />}
              {!landing && (
                <p className="text-sm leading-6">
                  Sollen auch Anfragen aus dem Kontaktformular ins Portal kommen, geben Sie Claude stattdessen
                  die ganze Anleitung.
                </p>
              )}
              <CopyButton text={instructions} label="Anleitung kopieren" />
              <details className="text-sm">
                <summary className="text-muted hover:text-ink w-fit cursor-pointer select-none">
                  Anleitung ansehen
                </summary>
                <pre
                  tabIndex={0}
                  className="bg-subtle mt-3 max-h-96 overflow-auto rounded-xl p-4 font-mono text-xs leading-5 whitespace-pre-wrap"
                >
                  {instructions}
                </pre>
              </details>
            </div>
          </Step>

          <Step
            number={2}
            title={landing ? "Geheimen Schlüssel eintragen" : "Kontaktformular anbinden (optional)"}
            description="Mit dem Schlüssel darf die Seite Leads schicken. Er steht absichtlich nicht in der Anleitung: Sie tragen ihn einmal selbst in Vercel ein."
          >
            <div className="space-y-4">
              {activeKeys.length > 0 && (
                <ul className="divide-line bg-subtle divide-y overflow-hidden rounded-xl">
                  {activeKeys.map((k) => (
                    <li key={k.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span aria-hidden className="bg-ok size-2 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-sm">{k.key_prefix}…</p>
                        <p className="text-muted truncate text-xs">
                          {k.last_used_at
                            ? `Zuletzt benutzt am ${formatDate(k.last_used_at)}`
                            : `Erzeugt am ${formatDate(k.created_at)}, noch nicht benutzt`}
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
              <ApiKeyForm siteId={site.id} first={!hasKey} />
              {revokedKeys.length > 0 && (
                <details>
                  <summary className="text-muted hover:text-ink w-fit cursor-pointer text-sm select-none">
                    Gesperrte Schlüssel ({revokedKeys.length})
                  </summary>
                  <ul className="mt-2 space-y-1">
                    {revokedKeys.map((k) => (
                      <li key={k.id} className="text-muted text-xs">
                        <code className="font-mono">{k.key_prefix}…</code> · gesperrt am{" "}
                        {formatDate(k.revoked_at!)}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </Step>
        </div>

        <div className="space-y-6 max-lg:order-last">
          <Card title="Kommt alles an?" description="Das Portal prüft die Verbindung live.">
            <LiveCheck
              key={`${site.domains[0]}${site.path}`}
              url={`/admin/clients/${id}/sites/${site.id}/check`}
              site={{ kind: site.kind, hasKey }}
              initial={{
                code: null,
                firstVisitAt: connection.firstVisitAt,
                lastLeadAt: connection.lastLeadAt,
              }}
            />
          </Card>
          <Card title="Einstellungen">
            <SiteSettings
              site={site}
              address={url?.replace("https://", "") ?? ""}
              campaigns={campaigns.map((c) => ({ id: c.id, name: c.name }))}
            />
          </Card>
        </div>
      </div>
    </Page>
  );
}

function Step({
  number,
  title,
  description,
  children,
}: {
  number: number;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card title={`${number}. ${title}`} description={description}>
      {children}
    </Card>
  );
}
