import type { FieldConfig } from "@/lib/field-config";
import { siteUrl, snippetFor } from "./sites";

/** What connecting a page needs: the instruction for Claude and the state of the three checks. */

interface ConnectInput {
  appUrl: string;
  site: { site_id: string; label: string; domains: readonly string[]; path: string; kind: SiteKind };
  campaign: string | null;
  fields: FieldConfig;
}
type SiteKind = "landing_page" | "website";

function fieldLine(f: FieldConfig[number]): string {
  const type =
    f.type === "number" ? "Zahl" : f.type === "select" ? `Auswahl: ${(f.options ?? []).join(" | ")}` : "Text";
  return `   - "${f.key}": ${f.label} (${type}${f.required ? ", Pflicht" : ""})`;
}

/**
 * Instruction to paste into Claude, which then builds the connection into the page's code.
 * It names the environment variables but never contains the key itself.
 */
export function connectInstructions({ appUrl, site, campaign, fields }: ConnectInput): string {
  const portal = appUrl.replace(/\/+$/, "");
  const page = site.kind === "landing_page" ? "Landingpage" : "Website";
  const url = siteUrl(site);
  const form = site.kind === "landing_page" ? "das Formular" : "das Kontaktformular";
  return [
    `Binde diese ${page} an das Kundenportal von Adovation an. Ändere dabei nichts am Aussehen und an den Texten der Seite.`,
    "",
    `Seite: ${site.label || page}${url ? ` (${url})` : ""}`,
    ...(campaign ? [`Kampagne: ${campaign}`] : []),
    "",
    "1. Besuche zählen",
    `   Füge auf jeder Seite in den <head> ein (${site.kind === "landing_page" ? "auch Formular-, Danke- und Terminseite" : "am besten im gemeinsamen Layout"}):`,
    `   ${snippetFor(portal, site.site_id)}`,
    `   Hat die Seite eine Content-Security-Policy, erlaube ${new URL(portal).origin} in script-src und connect-src.`,
    "   Entferne ein schon vorhandenes t.js-Skript des Portals mit einer anderen data-site.",
    "",
    "2. Schritte melden",
    "   Das Skript liest window.dataLayer. Melde dort (einmal pro Ereignis):",
    ...(site.kind === "landing_page"
      ? [
          '   - bei jedem Schritt, auch jeder Frage eines Quiz: { event: "page_step_view", page_name: "<Name des Schritts>" }',
        ]
      : []),
    '   - nach erfolgreich abgeschicktem Formular: { event: "lead_form_submit" }',
    '   - nach gebuchtem Termin, falls es eine Terminbuchung gibt: { event: "calendly_termin_gebucht" }',
    "",
    "3. Anfragen ans Portal schicken",
    `   Der Browser schickt ${form} an eine eigene Server-Route der Seite (z. B. POST /api/lead). Nur diese Route spricht mit dem Portal:`,
    "   POST ${PORTAL_URL}/api/leads",
    "   Authorization: Bearer ${PORTAL_API_KEY}",
    "   Content-Type: application/json",
    "   X-Lead-Client-IP: <IP des Besuchers, erster Wert aus x-forwarded-for>",
    "",
    "   Body:",
    "   {",
    '     "name": "…", "phone": "…", "email": "…", "postal_code": "…",',
    '     "fields": { … },',
    `     "meta": { "landing_page": "<Adresse der ersten Seite ohne Parameter>",${campaign ? ` "campaign": ${JSON.stringify(campaign)},` : ""}`,
    '               "utm_source": "…", "utm_medium": "…", "utm_campaign": "…", "utm_term": "…", "utm_content": "…",',
    '               "gclid": "…", "external_id": "<zufällige ID, pro Absenden einmal im Browser erzeugt>" },',
    '     "website": "<unsichtbares Feld gegen Spam, bei Menschen leer>"',
    "   }",
    "   Pflicht ist phone oder email. Merke dir UTM-Werte und gclid beim ersten Seitenaufruf, damit sie beim Absenden noch da sind.",
    ...(fields.length > 0
      ? [
          "   In fields gehören genau diese Angaben, alles andere verwirft das Portal:",
          ...fields.map(fieldLine),
        ]
      : ["   Für diesen Kunden sind keine weiteren Formularfelder angelegt, lass fields leer."]),
    "",
    "   Antworten: 201 oder 200 bedeutet gespeichert, erst dann die Danke-Seite zeigen. Bei 422 steht in errors, welche Angabe fehlt: am Formular anzeigen.",
    "   Bei jedem anderen Fehler darf die Anfrage nicht verloren gehen: Schicke sie über den vorhandenen Mailversand der Seite an Adovation. Gibt es keinen, zeige dem Besucher eine Fehlermeldung mit Telefonnummer und sage mir Bescheid.",
    "",
    "4. Zugangsdaten",
    `   Umgebungsvariablen (nur auf dem Server, nie im Browser und nie im Code): PORTAL_URL=${portal} und PORTAL_API_KEY.`,
    "   Den Wert von PORTAL_API_KEY trage ich selbst in Vercel ein. Frag nicht danach und schreib ihn nirgends hin.",
    "",
    "5. Prüfen",
    "   Teste nach dem Veröffentlichen mit dem Namen „Test“ im Formular. Solche Anfragen erkennt das Portal, der Kunde bekommt keine Mail.",
  ].join("\n");
}
