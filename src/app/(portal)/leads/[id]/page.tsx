import { pageTitle } from "@/lib/brand";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status-badge";
import { Icon, type IconName } from "@/components/icons";
import {
  Card,
  dangerButton,
  FormError,
  Page,
  PageHeader,
  primaryButton,
  secondaryButton,
  signalButton,
  textLink,
} from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { parseFieldConfig } from "@/lib/field-config";
import { formatCurrency, formatDateTime, telHref } from "@/lib/format";
import { isLeadStatus, STATUS_LABELS } from "@/lib/leads/constants";
import { isOpenStatus } from "@/lib/leads/follow-up";
import { leadOrigin } from "@/lib/leads/origin";
import { getLead } from "@/lib/leads/queries";
import { berlinToday } from "@/lib/tracking/range";
import { deleteLead, toggleTestLead } from "../actions";
import { FollowUpForm } from "./follow-up-form";
import { NoteForm, StatusControls } from "./lead-actions";

export const metadata = { title: pageTitle("Lead") };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted text-[13px]">{label}</dt>
      <dd className="mt-0.5 text-sm leading-6 font-medium break-words">{children}</dd>
    </div>
  );
}

const EVENT_ICONS: Record<string, IconName> = {
  status_change: "check",
  note: "note",
  email_sent: "mail",
  reminder_sent: "bell",
  follow_up: "today",
};

function TimelineItem({ icon, meta, children }: { icon: IconName; meta: string; children: React.ReactNode }) {
  return (
    <li className="before:bg-line relative flex gap-3.5 pb-6 before:absolute before:top-7 before:bottom-0 before:left-[13.5px] before:w-px last:pb-0 last:before:hidden">
      <span className="bg-subtle text-muted flex size-7 shrink-0 items-center justify-center rounded-full">
        <Icon name={icon} className="size-4" />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="text-sm leading-6 break-words whitespace-pre-wrap">{children}</p>
        <p className="text-muted text-xs">{meta}</p>
      </div>
    </li>
  );
}

export default async function LeadDetailPage({ params, searchParams }: PageProps<"/leads/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const session = await requireSession();
  const admin = session.profile.role === "admin";
  const result = await getLead(id);
  if (!result) notFound();
  const { lead, events } = result;

  const fieldConfig = parseFieldConfig(lead.clients?.field_config);
  const fields = (
    lead.fields && typeof lead.fields === "object" && !Array.isArray(lead.fields) ? lead.fields : {}
  ) as Record<string, unknown>;
  const configured = fieldConfig.filter((f) => fields[f.key] !== undefined && fields[f.key] !== "");
  const extraKeys = Object.keys(fields).filter((k) => !fieldConfig.some((f) => f.key === k));

  const source = leadOrigin(lead);
  // Clients see the plain-language part; tracking details are for Adovation.
  const origin: [string, string | null][] = [
    [source?.kind === "website" ? "Website" : "Kampagne", source?.name ?? null],
    ["Seite", lead.landing_page],
    ["Suchbegriff bei Google", lead.utm_term],
    ...(admin
      ? ([
          ["Kampagne laut Landingpage", lead.campaign !== source?.name ? lead.campaign : null],
          ["Quelle / Medium", [lead.utm_source, lead.utm_medium].filter(Boolean).join(" / ") || null],
          ["Anzeigen-Kampagne (UTM)", lead.utm_campaign],
          ["Anzeigen-Variante (UTM)", lead.utm_content],
          ["Google-Klick-ID (GCLID)", lead.gclid],
        ] as [string, string | null][])
      : []),
  ];

  const actorName = (actor: string | null, name: string | null | undefined) =>
    actor === null ? "System" : actor === session.userId ? "Sie" : (name ?? "Team");

  const contactButton = "min-h-12 min-w-0 px-5 !text-[15px]";

  return (
    <Page>
      <PageHeader
        back={
          sp.von === "board"
            ? { href: "/leads/board", label: "Zum Board" }
            : { href: "/leads", label: "Alle Leads" }
        }
        title={lead.name || "Ohne Namen"}
        badge={
          <>
            <StatusBadge status={lead.status} />
            {lead.is_test && <span className="text-muted text-sm">(Test-Lead)</span>}
          </>
        }
        subtitle={`Eingegangen am ${formatDateTime(lead.created_at)}${
          admin && lead.clients?.name ? ` · ${lead.clients.name}` : ""
        }`}
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-5">
        <div className="space-y-4 lg:space-y-5">
          {(lead.phone || lead.email) && (
            <div className="grid gap-2 sm:grid-cols-2">
              {lead.phone && (
                <a
                  href={telHref(lead.phone)}
                  className={`${lead.status === "new" ? signalButton : primaryButton} ${contactButton}`}
                >
                  <Icon name="phone" /> <span className="truncate">Anrufen: {lead.phone}</span>
                </a>
              )}
              {lead.email && (
                <a href={`mailto:${lead.email}`} className={`${secondaryButton} ${contactButton}`}>
                  <Icon name="mail" /> <span className="truncate">E-Mail: {lead.email}</span>
                </a>
              )}
            </div>
          )}

          <Card
            title="Wie ist der Stand?"
            description={
              lead.status === "won" && lead.deal_value !== null
                ? `Auftragswert: ${formatCurrency(Number(lead.deal_value))}`
                : "Tippen Sie an, was zuletzt passiert ist. So behalten alle den Überblick."
            }
          >
            <StatusControls
              leadId={lead.id}
              status={lead.status}
              dealValue={lead.deal_value !== null ? Number(lead.deal_value) : null}
            />
          </Card>

          {isOpenStatus(lead.status) && (
            <Card
              title="Wann geht es weiter?"
              description="An diesem Tag steht der Lead unter „Heute zu tun“ und auf dem Dashboard, damit Sie ihn nicht vergessen."
            >
              <FollowUpForm
                key={`${lead.follow_up_on}|${lead.follow_up_note}`}
                leadId={lead.id}
                day={lead.follow_up_on}
                note={lead.follow_up_note}
                today={berlinToday()}
              />
            </Card>
          )}

          <Card title="Angaben aus dem Formular">
            <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              <Row label="Name">{lead.name || "–"}</Row>
              <Row label="Telefonnummer">
                {lead.phone ? (
                  <a href={telHref(lead.phone)} className={textLink}>
                    {lead.phone}
                  </a>
                ) : (
                  "–"
                )}
              </Row>
              <Row label="E-Mail">
                {lead.email ? (
                  <a href={`mailto:${lead.email}`} className={textLink}>
                    {lead.email}
                  </a>
                ) : (
                  "–"
                )}
              </Row>
              <Row label="Postleitzahl">{lead.postal_code || "–"}</Row>
              {configured.map((f) => (
                <Row key={f.key} label={f.label}>
                  {String(fields[f.key])}
                </Row>
              ))}
              {extraKeys.map((k) => (
                <Row key={k} label={k}>
                  {String(fields[k])}
                </Row>
              ))}
            </dl>
          </Card>

          {origin.some(([, v]) => v) && (
            <Card title="Woher kam der Lead?">
              <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                {origin
                  .filter(([, v]) => v)
                  .map(([label, value]) => (
                    <Row key={label} label={label}>
                      <span className="text-sm">{value}</span>
                    </Row>
                  ))}
              </dl>
            </Card>
          )}
        </div>

        <div className="space-y-4 lg:space-y-5">
          <Card
            title="Notizen und Verlauf"
            description="Notizen sehen alle, die Zugang zu diesem Lead haben."
          >
            <NoteForm leadId={lead.id} />
            <ol className="border-line mt-6 border-t pt-6">
              {events.map((e) => (
                <TimelineItem
                  key={e.id}
                  icon={EVENT_ICONS[e.type] ?? "note"}
                  meta={`${formatDateTime(e.created_at)} · ${actorName(e.actor, e.profiles?.full_name)}`}
                >
                  {e.type === "status_change"
                    ? `Status: ${isLeadStatus(e.from_status) ? STATUS_LABELS[e.from_status] : "–"} → ${
                        isLeadStatus(e.to_status) ? STATUS_LABELS[e.to_status] : "–"
                      }${e.note ? ` (${e.note})` : ""}`
                    : e.type === "note" || e.type === "follow_up"
                      ? e.note
                      : e.type === "email_sent"
                        ? (e.note ?? "Benachrichtigung gesendet")
                        : (e.note ?? "Erinnerung gesendet")}
                </TimelineItem>
              ))}
              <TimelineItem icon="leads" meta={`${formatDateTime(lead.created_at)} · System`}>
                Lead eingegangen
              </TimelineItem>
            </ol>
          </Card>

          {admin && (
            <section className="border-line-strong space-y-4 rounded-2xl border border-dashed p-5 sm:p-6">
              <h2 className="text-sm font-semibold">Verwaltung (nur für Adovation sichtbar)</h2>
              <form action={toggleTestLead}>
                <input type="hidden" name="leadId" value={lead.id} />
                <input type="hidden" name="isTest" value={lead.is_test ? "false" : "true"} />
                <button type="submit" className={secondaryButton}>
                  {lead.is_test ? "Nicht mehr als Test markieren" : "Als Test-Lead markieren"}
                </button>
              </form>
              <form action={deleteLead} className="space-y-3">
                <input type="hidden" name="leadId" value={lead.id} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="confirm" className="switch" />
                  Lead mit Verlauf endgültig löschen
                </label>
                <button type="submit" className={dangerButton}>
                  Löschen
                </button>
                {sp.delete === "confirm" && <FormError>Bitte zuerst bestätigen.</FormError>}
                {sp.delete === "failed" && <FormError>Löschen fehlgeschlagen.</FormError>}
              </form>
            </section>
          )}
        </div>
      </div>
    </Page>
  );
}
