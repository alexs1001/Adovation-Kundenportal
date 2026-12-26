import Link from "next/link";
import { Icon } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { Card, Notice, Page, PageHeader, secondaryButton, signalButton, textLink } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { NoteForm, StatusControls } from "../[id]/lead-actions";

export const metadata = { title: pageTitle("Beispiel-Lead") };

const FIELDS = [
  ["Name", "Max Mustermann"],
  ["Telefonnummer", "0171 3920012"],
  ["E-Mail", "max@example.de"],
  ["Postleitzahl", "63128"],
];

const contactButton = "min-h-12 min-w-0 px-5 !text-[15px]";

/**
 * Made-up lead for the guided tour (lib/tour/steps.ts), so new users see how a lead
 * looks before the first real one arrives. Nothing on it can be used or is stored.
 */
export default async function ExampleLeadPage() {
  await requireSession();
  return (
    <Page>
      <PageHeader
        back={{ href: "/leads", label: "Alle Leads" }}
        title="Max Mustermann"
        badge={<StatusBadge status="new" />}
        subtitle="Beispiel mit erfundenen Daten"
      />
      <Notice tone="info">
        Das ist ein Beispiel aus dem Rundgang, die Knöpfe haben hier keine Funktion.{" "}
        <Link href="/leads" className={textLink}>
          Zu Ihren Leads
        </Link>
      </Notice>

      <div
        inert
        className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-5"
      >
        <div className="space-y-4 lg:space-y-5">
          <div data-tour="lead-contact" className="grid gap-2 sm:grid-cols-2">
            <span className={`${signalButton} ${contactButton}`}>
              <Icon name="phone" /> <span className="truncate">Anrufen: 0171 3920012</span>
            </span>
            <span className={`${secondaryButton} ${contactButton}`}>
              <Icon name="mail" /> <span className="truncate">E-Mail: max@example.de</span>
            </span>
          </div>
          <div data-tour="lead-status">
            <Card
              title="Wie ist der Stand?"
              description="Tippen Sie an, was zuletzt passiert ist. So behalten alle den Überblick."
            >
              <StatusControls leadId="beispiel" status="new" dealValue={null} />
            </Card>
          </div>
          <Card title="Angaben aus dem Formular">
            <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {FIELDS.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted text-[13px]">{label}</dt>
                  <dd className="mt-0.5 text-sm leading-6 font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
        <div data-tour="lead-notes">
          <Card
            title="Notizen und Verlauf"
            description="Notizen sehen alle, die Zugang zu diesem Lead haben."
          >
            <NoteForm leadId="beispiel" />
            <p className="border-line text-muted mt-6 flex items-center gap-3 border-t pt-6 text-sm">
              <Icon name="leads" className="size-4" /> Lead eingegangen
            </p>
          </Card>
        </div>
      </div>
    </Page>
  );
}
