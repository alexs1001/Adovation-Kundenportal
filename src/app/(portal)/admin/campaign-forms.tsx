"use client";

import { useActionState } from "react";
import { FormError, ghostButton, inputClass, primaryButton, secondaryButton } from "@/components/ui";
import type { FormState } from "./actions";
import {
  createCampaignAction,
  createSiteAction,
  deleteCampaignAction,
  deleteSiteAction,
  endCampaignAction,
  renameCampaignAction,
  updateSiteAction,
} from "./campaign-actions";

function TextField({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string } & React.ComponentProps<"input">) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className="text-muted block text-xs leading-5">{hint}</span>}
      <input {...input} aria-invalid={error ? true : undefined} className={`mt-1.5 ${inputClass}`} />
      {error && (
        <span className="mt-1.5 block">
          <FormError>{error}</FormError>
        </span>
      )}
    </label>
  );
}

export function NewCampaignForm({ clientId }: { clientId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createCampaignAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="clientId" value={clientId} />
      <TextField
        label="Name der Kampagne"
        name="name"
        required
        maxLength={80}
        placeholder="z. B. Keller abdichten Frühjahr"
        error={state.fieldErrors?.name}
      />
      <button type="submit" disabled={pending} className={primaryButton}>
        Kampagne anlegen
      </button>
      {state.error && <FormError>{state.error}</FormError>}
    </form>
  );
}

/** Name and address are all it takes; the page that follows leads through the rest. */
export function NewSiteForm({ clientId, campaignId }: { clientId: string; campaignId: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createSiteAction, {});
  const landing = campaignId !== null;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="clientId" value={clientId} />
      {campaignId && <input type="hidden" name="campaignId" value={campaignId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={landing ? "Name der Landingpage" : "Name der Website"}
          name="label"
          required
          maxLength={80}
          placeholder={landing ? "z. B. Landingpage Keller" : "z. B. Hauptseite"}
          error={state.fieldErrors?.label}
        />
        <TextField
          label="Webadresse"
          name="address"
          required
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          placeholder={landing ? "www.beispiel.de/keller" : "www.beispiel.de"}
          error={state.fieldErrors?.address}
        />
      </div>
      <button type="submit" disabled={pending} className={primaryButton}>
        {landing ? "Landingpage anbinden" : "Website anbinden"}
      </button>
      {state.error && <FormError>{state.error}</FormError>}
    </form>
  );
}

export function CampaignSettings({
  campaign,
  empty,
}: {
  campaign: { id: string; client_id: string; name: string; ended_at: string | null };
  /** Without landing pages it can be deleted. */
  empty: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(renameCampaignAction, {});
  const ids = (
    <>
      <input type="hidden" name="id" value={campaign.id} />
      <input type="hidden" name="clientId" value={campaign.client_id} />
    </>
  );
  return (
    <div className="space-y-5">
      <form action={action} className="space-y-4">
        {ids}
        <TextField
          key={campaign.name}
          label="Name der Kampagne"
          name="name"
          required
          maxLength={80}
          defaultValue={campaign.name}
          error={state.fieldErrors?.name}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className={secondaryButton}>
            Umbenennen
          </button>
          {state.ok && <span className="text-ok text-sm">Gespeichert</span>}
        </div>
        {state.error && <FormError>{state.error}</FormError>}
      </form>
      <form action={endCampaignAction} className="border-line space-y-3 border-t pt-5">
        {ids}
        <input type="hidden" name="ended" value={campaign.ended_at ? "false" : "true"} />
        <p className="text-muted text-[13px] leading-5">
          {campaign.ended_at
            ? "Die Kampagne ist beendet. Ihre Zahlen bleiben erhalten."
            : "Läuft die Werbung nicht mehr, beenden Sie die Kampagne. Zahlen und Leads bleiben, die Landingpage bleibt angebunden."}
        </p>
        <button type="submit" className={secondaryButton}>
          {campaign.ended_at ? "Wieder starten" : "Kampagne beenden"}
        </button>
      </form>
      {empty && (
        <form action={deleteCampaignAction}>
          {ids}
          <button type="submit" className={`${ghostButton} hover:!text-bad -ml-2.5`}>
            Leere Kampagne löschen
          </button>
        </form>
      )}
    </div>
  );
}

export function SiteSettings({
  site,
  address,
  campaigns,
}: {
  site: { id: string; client_id: string; label: string; domains: string[]; campaign_id: string | null };
  address: string;
  /** Where a landing page can move to. */
  campaigns: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateSiteAction, {});
  const landing = site.campaign_id !== null;
  const [, ...others] = site.domains;
  return (
    <div className="space-y-5">
      <form action={action} className="space-y-4">
        <input type="hidden" name="id" value={site.id} />
        <input type="hidden" name="clientId" value={site.client_id} />
        <TextField
          label="Name"
          name="label"
          required
          maxLength={80}
          defaultValue={site.label}
          error={state.fieldErrors?.label}
        />
        <TextField
          label="Webadresse"
          name="address"
          required
          inputMode="url"
          defaultValue={address}
          error={state.fieldErrors?.address}
        />
        <label className="block">
          <span className="text-sm font-medium">Weitere Adressen (optional)</span>
          <span className="text-muted block text-xs leading-5">
            Falls dieselbe Seite auch unter einer anderen Domain läuft. Eine pro Zeile. Mit und ohne „www.“
            zählt als dieselbe.
          </span>
          <textarea
            name="domains"
            rows={2}
            defaultValue={others.join("\n")}
            className={`mt-1.5 ${inputClass}`}
          />
          {state.fieldErrors?.domains && <FormError>{state.fieldErrors.domains}</FormError>}
        </label>
        {landing && (
          <label className="block">
            <span className="text-sm font-medium">Kampagne</span>
            <span className="text-muted block text-xs leading-5">
              Beim Wechsel ziehen alle bisherigen Besuche und Leads dieser Landingpage mit um.
            </span>
            <select
              name="campaignId"
              defaultValue={site.campaign_id!}
              className={`select mt-1.5 ${inputClass}`}
            >
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className={secondaryButton}>
            Speichern
          </button>
          {state.ok && <span className="text-ok text-sm">Gespeichert</span>}
        </div>
        {state.error && <FormError>{state.error}</FormError>}
      </form>
      <details className="border-line border-t pt-5 text-sm">
        <summary className="text-muted hover:text-bad w-fit cursor-pointer select-none">
          {landing ? "Landingpage löschen …" : "Website löschen …"}
        </summary>
        <form action={deleteSiteAction} className="mt-3 space-y-3">
          <input type="hidden" name="id" value={site.id} />
          <input type="hidden" name="clientId" value={site.client_id} />
          <p className="text-muted leading-6">
            Löscht alle gezählten Besuche dieser Seite endgültig. Ihr Schlüssel wird gesperrt, sie kann danach
            keine Leads mehr schicken. Bisherige Leads bleiben erhalten.
          </p>
          <button type="submit" className="text-bad font-medium underline underline-offset-4">
            Endgültig löschen
          </button>
        </form>
      </details>
    </div>
  );
}
