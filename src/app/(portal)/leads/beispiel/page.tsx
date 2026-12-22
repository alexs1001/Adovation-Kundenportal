import Link from "next/link";
import { Icon } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { Card, PageHeader } from "@/components/ui";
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

const contactButton =
  "flex min-w-0 items-center justify-center gap-2.5 rounded-xl px-5 py-4 text-base font-semibold";

/**
 * Made-up lead for the guided tour (lib/tour/steps.ts), so new users see how a lead
 * looks before the first real one arrives. Nothing on it can be used or is stored.
 */
export default async function ExampleLeadPage() {
  await requireSession();
  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/leads", label: "Alle Leads" }}
        title="Max Mustermann"
        badge={<StatusBadge status="new" />}
        subtitle="Beispiel mit erfundenen Daten"
      />
      <p className="bg-info-soft text-info rounded-xl px-4 py-3 text-sm">
        Das ist ein Beispiel aus dem Rundgang, die Knöpfe haben hier keine Funktion.{" "}
        <Link href="/leads" className="font-medium underline">
          Zu Ihren Leads
        </Link>
      </p>

      <div inert className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <div data-tour="lead-contact" className="grid gap-2 sm:grid-cols-2">
            <span className={`${contactButton} bg-accent text-white`}>
              <Icon name="phone" /> <span className="truncate">Anrufen: 0171 3920012</span>
            </span>
            <span className={`${contactButton} border-line-strong bg-surface border`}>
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
                  <dd className="mt-0.5 text-[15px] font-medium">{value}</dd>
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
    </div>
  );
}
