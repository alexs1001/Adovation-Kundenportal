"use client";

import { useActionState, useState } from "react";
import type { FieldDefinition } from "@/lib/field-config";
import type { FormState } from "./actions";

const input =
  "block w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-base outline-none focus:border-accent focus:ring-4 focus:ring-accent/20";

interface Props {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: {
    id: string;
    name: string;
    slug: string;
    notification_emails: string[];
    field_config: FieldDefinition[];
    active: boolean;
  };
  submitLabel: string;
}

const slugify = (v: string) =>
  v
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function ClientForm({ action, initial, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [fields, setFields] = useState<FieldDefinition[]>(initial?.field_config ?? []);

  const update = (i: number, patch: Partial<FieldDefinition>) =>
    setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const err = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-5">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="field_config" value={JSON.stringify(fields)} />

      <label className="block">
        <span className="text-sm font-medium">Name</span>
        <input
          name="name"
          required
          defaultValue={initial?.name}
          onChange={(e) => !slugTouched && setSlug(slugify(e.target.value))}
          className={`mt-1 ${input}`}
        />
        {err.name && <span className="text-sm text-red-600">{err.name}</span>}
      </label>

      <label className="block">
        <span className="text-sm font-medium">Kürzel</span>
        <input
          name="slug"
          required
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
          className={`mt-1 font-mono ${input}`}
        />
        <span className="text-muted text-xs">
          Für Logs und Auswertungen, z. B. „abdichtungsspezialisten“.
        </span>
        {err.slug && <span className="block text-sm text-red-600">{err.slug}</span>}
      </label>

      <label className="block">
        <span className="text-sm font-medium">Empfänger der Lead-Mails</span>
        <textarea
          name="notification_emails"
          rows={2}
          defaultValue={initial?.notification_emails.join("\n")}
          placeholder="eine Adresse pro Zeile"
          className={`mt-1 ${input}`}
        />
        {err.notification_emails && <span className="text-sm text-red-600">{err.notification_emails}</span>}
      </label>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Zusatzfelder</legend>
        <p className="text-muted text-xs">
          Der Schlüssel ist der Feldname, den die Landingpage in <code>fields</code> sendet. Unbekannte Felder
          werden verworfen.
        </p>
        {fields.map((f, i) => (
          <div
            key={i}
            className="grid grid-cols-2 gap-2 rounded-2xl bg-zinc-50 p-3 sm:grid-cols-[1fr_1.4fr_auto_auto_auto]"
          >
            <input
              aria-label="Schlüssel"
              placeholder="schluessel"
              value={f.key}
              onChange={(e) => update(i, { key: e.target.value })}
              className={`font-mono text-sm ${input}`}
            />
            <input
              aria-label="Bezeichnung"
              placeholder="Bezeichnung"
              value={f.label}
              onChange={(e) => update(i, { label: e.target.value })}
              className={`text-sm ${input}`}
            />
            <select
              aria-label="Typ"
              value={f.type}
              onChange={(e) => update(i, { type: e.target.value as FieldDefinition["type"] })}
              className={`text-sm ${input}`}
            >
              <option value="text">Text</option>
              <option value="number">Zahl</option>
              <option value="select">Auswahl</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={f.required}
                onChange={(e) => update(i, { required: e.target.checked })}
              />
              Pflicht
            </label>
            <button
              type="button"
              onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}
              className="text-muted rounded-lg px-2 text-sm hover:text-red-600"
            >
              Entfernen
            </button>
            {f.type === "select" && (
              <input
                aria-label="Optionen"
                placeholder="Optionen, durch Komma getrennt"
                value={(f.options ?? []).join(", ")}
                onChange={(e) =>
                  update(i, {
                    options: e.target.value
                      .split(",")
                      .map((o) => o.trim())
                      .filter(Boolean),
                  })
                }
                className={`col-span-full text-sm ${input}`}
              />
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => setFields((fs) => [...fs, { key: "", label: "", type: "text", required: false }])}
          className="rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50"
        >
          + Feld hinzufügen
        </button>
        {err.field_config && <p className="text-sm text-red-600">{err.field_config}</p>}
      </fieldset>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={initial?.active ?? true} />
        Aktiv (nimmt Leads an)
      </label>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">Gespeichert.</p>}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60"
      >
        {submitLabel}
      </button>
    </form>
  );
}
