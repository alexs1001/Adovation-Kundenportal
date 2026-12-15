import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status-badge";
import { BackLink, Card } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { parseFieldConfig } from "@/lib/field-config";
import { formatCurrency, formatDateTime, telHref } from "@/lib/format";
import { isLeadStatus, STATUS_LABELS } from "@/lib/leads/constants";
import { getLead } from "@/lib/leads/queries";
import { deleteLead, toggleTestLead } from "../actions";
import { NoteForm, StatusControls } from "./lead-actions";

export const metadata = { title: "Lead · Adovation Kundenportal" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:gap-4">
      <dt className="text-muted text-sm sm:w-48 sm:shrink-0">{label}</dt>
      <dd className="text-base break-words">{children}</dd>
    </div>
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

  // Clients see the plain-language part; tracking details are for Adovation.
  const origin: [string, string | null][] = [
    ["Landingpage", lead.landing_page],
    ["Kampagne", lead.campaign],
    ["Suchbegriff bei Google", lead.utm_term],
    ...(admin
      ? ([
          ["Quelle / Medium", [lead.utm_source, lead.utm_medium].filter(Boolean).join(" / ") || null],
          ["Anzeigen-Kampagne (UTM)", lead.utm_campaign],
          ["Anzeigen-Variante (UTM)", lead.utm_content],
          ["Google-Klick-ID (GCLID)", lead.gclid],
        ] as [string, string | null][])
      : []),
  ];

  const actorName = (actor: string | null, name: string | null | undefined) =>
    actor === null ? "System" : actor === session.userId ? "Sie" : (name ?? "Team");

  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/leads">Alle Leads</BackLink>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">{lead.name || "Ohne Namen"}</h1>
          <StatusBadge status={lead.status} />
          {lead.is_test && <span className="text-muted text-sm">(Test-Lead)</span>}
        </div>
        <p className="text-muted mt-1 text-sm">
          Eingegangen am {formatDateTime(lead.created_at)}
          {admin && lead.clients?.name ? ` · ${lead.clients.name}` : ""}
        </p>
      </div>

      {(lead.phone || lead.email) && (
        <div className="grid gap-2 sm:grid-cols-2">
          {lead.phone && (
            <a
              href={telHref(lead.phone)}
              className="flex items-center justify-center rounded-2xl bg-zinc-900 px-4 py-4 text-base font-medium text-white"
            >
              Anrufen: {lead.phone}
            </a>
          )}
          {lead.email && (
            <a
              href={`mailto:${lead.email}`}
              className="flex items-center justify-center truncate rounded-2xl border border-zinc-200 bg-white px-4 py-4 text-base font-medium"
            >
              E-Mail: {lead.email}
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

      <Card title="Angaben aus dem Formular">
        <dl className="-my-2.5 divide-y divide-zinc-100">
          <Row label="Name">{lead.name || "–"}</Row>
          <Row label="Telefonnummer">{lead.phone ? <a href={telHref(lead.phone)}>{lead.phone}</a> : "–"}</Row>
          <Row label="E-Mail">{lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : "–"}</Row>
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

      <Card title="Notizen und Verlauf" description="Notizen sehen alle, die Zugang zu diesem Lead haben.">
        <NoteForm leadId={lead.id} />
        <ol className="mt-6 space-y-4 border-l border-zinc-200 pl-4">
          {events.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-white bg-zinc-300" />
              <p className="text-muted text-xs">
                {formatDateTime(e.created_at)} · {actorName(e.actor, e.profiles?.full_name)}
              </p>
              <p className="mt-0.5 text-sm whitespace-pre-wrap">
                {e.type === "status_change"
                  ? `Status: ${isLeadStatus(e.from_status) ? STATUS_LABELS[e.from_status] : "–"} → ${
                      isLeadStatus(e.to_status) ? STATUS_LABELS[e.to_status] : "–"
                    }${e.note ? ` (${e.note})` : ""}`
                  : e.type === "note"
                    ? e.note
                    : e.type === "email_sent"
                      ? (e.note ?? "Benachrichtigung gesendet")
                      : (e.note ?? "Erinnerung gesendet")}
              </p>
            </li>
          ))}
          <li className="relative">
            <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-white bg-zinc-300" />
            <p className="text-muted text-xs">{formatDateTime(lead.created_at)} · System</p>
            <p className="mt-0.5 text-sm">Lead eingegangen</p>
          </li>
        </ol>
      </Card>

      {origin.some(([, v]) => v) && (
        <Card title="Woher kam der Lead?">
          <dl className="-my-2.5 divide-y divide-zinc-100">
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

      {admin && (
        <section className="space-y-4 rounded-3xl border border-dashed border-zinc-300 p-5 sm:p-6">
          <h2 className="text-sm font-semibold">Verwaltung (nur für Adovation sichtbar)</h2>
          <form action={toggleTestLead}>
            <input type="hidden" name="leadId" value={lead.id} />
            <input type="hidden" name="isTest" value={lead.is_test ? "false" : "true"} />
            <button
              type="submit"
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm hover:bg-zinc-50"
            >
              {lead.is_test ? "Nicht mehr als Test markieren" : "Als Test-Lead markieren"}
            </button>
          </form>
          <form action={deleteLead} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="leadId" value={lead.id} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" />
              Lead mit Verlauf endgültig löschen
            </label>
            <button
              type="submit"
              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white"
            >
              Löschen
            </button>
            {sp.delete === "confirm" && (
              <span className="text-sm text-red-600">Bitte zuerst bestätigen.</span>
            )}
            {sp.delete === "failed" && <span className="text-sm text-red-600">Löschen fehlgeschlagen.</span>}
          </form>
        </section>
      )}
    </div>
  );
}
