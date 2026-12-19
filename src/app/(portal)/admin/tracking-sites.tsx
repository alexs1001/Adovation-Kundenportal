"use client";

import { useActionState } from "react";
import { inputClass, primaryButton, secondaryButton } from "@/components/ui";
import type { Tables } from "@/lib/database.types";
import {
  createTrackingSiteAction,
  deleteTrackingSiteAction,
  updateTrackingSiteAction,
  type FormState,
} from "./actions";

type Site = Tables<"tracking_sites">;

function DomainsField({ defaultValue, error }: { defaultValue?: string; error?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">Domains der Seite</span>
      <span className="text-muted block text-xs">
        Nur von diesen Adressen werden Besuche gezählt, z. B. <code>www.beispiel.de</code>. Eine pro Zeile.
        Solange keine Domain eingetragen ist, zählt die Seite nichts.
      </span>
      <textarea
        name="domains"
        rows={2}
        defaultValue={defaultValue}
        placeholder="www.beispiel.de"
        className={`mt-1.5 font-mono text-sm ${inputClass}`}
      />
      {error && <span className="text-sm text-red-600">{error}</span>}
    </label>
  );
}

function EditSite({ site }: { site: Site }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateTrackingSiteAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={site.id} />
      <input type="hidden" name="clientId" value={site.client_id} />
      <label className="block">
        <span className="text-sm font-medium">Bezeichnung</span>
        <input name="label" defaultValue={site.label} maxLength={80} className={`mt-1.5 ${inputClass}`} />
      </label>
      <DomainsField defaultValue={site.domains.join("\n")} error={state.fieldErrors?.domains} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={secondaryButton}>
          Speichern
        </button>
        {state.ok && <span className="text-sm text-emerald-700">Gespeichert</span>}
        {state.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}

export function TrackingSiteSettings({ site }: { site: Site }) {
  return (
    <details className="text-sm">
      <summary className="text-muted cursor-pointer select-none hover:text-zinc-900">
        Bezeichnung und Domains ändern
      </summary>
      <div className="mt-3 space-y-4">
        <EditSite site={site} />
        <form
          action={deleteTrackingSiteAction}
          onSubmit={(e) => {
            if (!window.confirm("Seite und alle gezählten Besuche dieser Seite endgültig löschen?")) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="id" value={site.id} />
          <input type="hidden" name="clientId" value={site.client_id} />
          <button type="submit" className="text-muted text-xs hover:text-red-600">
            Seite mit allen Besuchsdaten löschen
          </button>
        </form>
      </div>
    </details>
  );
}

export function NewTrackingSiteForm({ clientId }: { clientId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createTrackingSiteAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <p className="text-sm font-medium">Neue Seite messen</p>
      <input
        name="label"
        placeholder="Bezeichnung, z. B. Landingpage Demo-Anfrage"
        aria-label="Bezeichnung der Seite"
        maxLength={80}
        className={inputClass}
      />
      <DomainsField error={state.fieldErrors?.domains} />
      <button type="submit" disabled={pending} className={primaryButton}>
        Seite anlegen
      </button>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
