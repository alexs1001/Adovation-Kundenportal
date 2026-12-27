"use client";

import { useActionState, useState } from "react";
import { Card, inputClass, primaryButton, FormError } from "@/components/ui";
import type { FieldDefinition } from "@/lib/field-config";
import type { FormState } from "./actions";

interface Props {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: {
    id: string;
    name: string;
    slug: string;
    notification_emails: string[];
    field_config: FieldDefinition[];
    active: boolean;
    show_reports: boolean;
    show_campaigns: boolean;
    show_website: boolean;
  };
  submitLabel: string;
}

const transliterate = (v: string) =>
  v.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");

const slugify = (v: string) =>
  transliterate(v)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Technical field name derived from the label, e.g. "Gebäudetyp" → "gebaeudetyp". */
const fieldKey = (label: string) =>
  transliterate(label)
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+|_+$/g, "")
    .slice(0, 40);

const TYPE_LABELS: Record<FieldDefinition["type"], string> = {
  text: "Freitext",
  number: "Zahl",
  select: "Auswahl",
};

export function ClientForm({ action, initial, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [fields, setFields] = useState<FieldDefinition[]>(initial?.field_config ?? []);

  const update = (i: number, patch: Partial<FieldDefinition>) =>
    setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const err = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-6">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="field_config" value={JSON.stringify(fields)} />

      <Card title="Allgemein" description="Name des Kunden und wer über neue Leads informiert wird.">
        <div className="space-y-5">
          <label className="block">
            <span className="text-sm font-medium">Firmenname</span>
            <input
              name="name"
              required
              defaultValue={initial?.name}
              placeholder="z. B. Abdichtungsspezialisten GmbH"
              onChange={(e) => !slugTouched && setSlug(slugify(e.target.value))}
              className={`mt-1.5 ${inputClass}`}
            />
            {err.name && <span className="text-bad text-sm">{err.name}</span>}
          </label>

          <label className="block">
            <span className="text-sm font-medium">E-Mail-Empfänger für neue Leads</span>
            <span className="text-muted block text-xs">
              Diese Adressen bekommen bei jedem neuen Lead sofort eine E-Mail. Eine Adresse pro Zeile.
            </span>
            <textarea
              name="notification_emails"
              rows={2}
              defaultValue={initial?.notification_emails.join("\n")}
              placeholder="info@kunde.de"
              className={`mt-1.5 ${inputClass}`}
            />
            {err.notification_emails && <span className="text-bad text-sm">{err.notification_emails}</span>}
          </label>

          <label className="bg-subtle flex items-start gap-3 rounded-xl p-4">
            <input
              type="checkbox"
              name="active"
              defaultChecked={initial?.active ?? true}
              className="switch mt-0.5"
            />
            <span>
              <span className="block text-sm font-medium">Kunde ist aktiv</span>
              <span className="text-muted block text-xs leading-5">
                Nur aktive Kunden bekommen neue Leads. Ausschalten, wenn die Zusammenarbeit pausiert.
              </span>
            </span>
          </label>

          <details className="group" open={Boolean(err.slug)}>
            <summary className="text-muted hover:text-ink cursor-pointer text-sm select-none">
              Erweitert
            </summary>
            <label className="mt-3 block">
              <span className="text-sm font-medium">Interne Kennung</span>
              <span className="text-muted block text-xs">
                Wird automatisch aus dem Namen erzeugt und intern für Auswertungen genutzt. Muss nicht
                geändert werden.
              </span>
              <input
                name="slug"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                className={`mt-1.5 font-mono text-sm ${inputClass}`}
              />
              {err.slug && <span className="text-bad block text-sm">{err.slug}</span>}
            </label>
          </details>
        </div>
      </Card>

      <Card
        title="Was der Kunde gebucht hat"
        description="Nur diese Bereiche erscheinen im Menü des Kunden. Sie selbst sehen als Admin immer alles."
      >
        <div className="space-y-2">
          <label className="bg-subtle flex items-start gap-3 rounded-xl p-4">
            <input type="checkbox" checked disabled readOnly className="switch mt-0.5 opacity-50" />
            <span>
              <span className="block text-sm font-medium">Leads</span>
              <span className="text-muted block text-xs leading-5">Immer sichtbar.</span>
            </span>
          </label>
          {(
            [
              [
                "show_campaigns",
                "Kampagnen",
                "Landingpages für Werbekampagnen mit Besuchern, Anfragen und Aufträgen je Kampagne.",
                initial?.show_campaigns ?? false,
              ],
              [
                "show_website",
                "Website",
                "Besucher der eigenen Website, beliebte Seiten und woher die Besucher kommen.",
                initial?.show_website ?? false,
              ],
              [
                "show_reports",
                "Auswertung",
                "Kennzahlen zu den eigenen Leads: Kontaktquote, Termine, Aufträge, Auftragswert.",
                initial?.show_reports ?? true,
              ],
            ] as const
          ).map(([name, label, hint, checked]) => (
            <label key={name} className="bg-subtle flex items-start gap-3 rounded-xl p-4">
              <input type="checkbox" name={name} defaultChecked={checked} className="switch mt-0.5" />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="text-muted block text-xs leading-5">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </Card>

      <Card
        title="Formularfelder"
        description="Welche Angaben neben Name, Telefon, E-Mail und PLZ aus dem Formular der Landingpage kommen, z. B. Gebäudetyp oder Problem. Sie erscheinen in dieser Reihenfolge im Lead und in der E-Mail."
      >
        <div className="space-y-3">
          {fields.length === 0 && (
            <p className="text-muted bg-subtle rounded-xl px-4 py-3 text-sm">Noch keine Formularfelder.</p>
          )}
          {fields.map((f, i) => (
            <div key={i} className="bg-subtle space-y-3 rounded-xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted text-xs font-medium">Feld {i + 1}</span>
                <button
                  type="button"
                  onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}
                  className="text-muted hover:text-bad text-xs"
                >
                  Entfernen
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr]">
                <label className="block">
                  <span className="text-xs font-medium">Bezeichnung</span>
                  <input
                    placeholder="z. B. Gebäudetyp"
                    value={f.label}
                    onChange={(e) => {
                      const label = e.target.value;
                      // Keep the technical name in sync until someone edits it by hand.
                      const auto = !f.key || f.key === fieldKey(f.label);
                      update(i, auto ? { label, key: fieldKey(label) } : { label });
                    }}
                    className={`mt-1 ${inputClass}`}
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium">Antwortart</span>
                  <select
                    value={f.type}
                    onChange={(e) => update(i, { type: e.target.value as FieldDefinition["type"] })}
                    className={`mt-1 ${inputClass}`}
                  >
                    {(Object.keys(TYPE_LABELS) as FieldDefinition["type"][]).map((t) => (
                      <option key={t} value={t}>
                        {TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {f.type === "select" && (
                <label className="block">
                  <span className="text-xs font-medium">Antwortmöglichkeiten</span>
                  <input
                    placeholder="durch Komma getrennt, z. B. Einfamilienhaus, Mehrfamilienhaus"
                    value={(f.options ?? []).join(", ")}
                    onChange={(e) =>
                      update(i, {
                        options: e.target.value
                          .split(",")
                          .map((o) => o.trim())
                          .filter(Boolean),
                      })
                    }
                    className={`mt-1 ${inputClass}`}
                  />
                </label>
              )}
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={f.required}
                    onChange={(e) => update(i, { required: e.target.checked })}
                    className="switch"
                  />
                  Pflichtfeld
                </label>
                <details className="text-muted text-xs">
                  <summary className="hover:text-ink cursor-pointer select-none">
                    Technischer Name: <code className="font-mono">{f.key || "–"}</code>
                  </summary>
                  <label className="mt-2 block">
                    <span>So heißt das Feld im Code der Landingpage. Wird aus der Bezeichnung erzeugt.</span>
                    <input
                      aria-label="Technischer Name"
                      value={f.key}
                      onChange={(e) => update(i, { key: e.target.value })}
                      className="focus:border-accent border-line bg-surface text-ink mt-1 block w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs outline-none"
                    />
                  </label>
                </details>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setFields((fs) => [...fs, { key: "", label: "", type: "text", required: false }])}
            className="border-line-strong text-muted hover:bg-subtle w-full rounded-xl border border-dashed px-3 py-3 text-sm font-medium"
          >
            + Feld hinzufügen
          </button>
          {err.field_config && <FormError>{err.field_config}</FormError>}
        </div>
      </Card>

      <div className="border-line bg-surface/90 shadow-card z-10 flex flex-wrap items-center gap-3 rounded-2xl border p-3 backdrop-blur lg:sticky lg:bottom-4">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Wird gespeichert …" : submitLabel}
        </button>
        {state.error && <FormError>{state.error}</FormError>}
        {Object.keys(err).length > 0 && !state.error && (
          <p className="text-bad text-sm">Bitte die markierten Angaben prüfen.</p>
        )}
        {state.ok && <p className="text-ok text-sm">Gespeichert.</p>}
      </div>
    </form>
  );
}
