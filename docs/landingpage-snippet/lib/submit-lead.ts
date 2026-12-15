import { readAttribution } from "./attribution";

export interface LeadInput {
  name?: string;
  phone?: string;
  email?: string;
  postal_code?: string;
  /** Client-specific fields; keys must match the portal's field config. */
  fields?: Record<string, string | number>;
  /** Honeypot value, must stay empty. */
  website?: string;
}

export type SubmitResult = { ok: true } | { ok: false; errors?: Record<string, string>; message: string };

/**
 * Sends the form to the landing page's own /api/lead route.
 * Pass the same externalId on retries so the portal does not create duplicates.
 */
export async function submitLead(
  input: LeadInput,
  externalId: string,
  campaign?: string,
): Promise<SubmitResult> {
  const attribution = readAttribution();
  try {
    const res = await fetch("/api/lead", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...input, meta: { ...attribution, campaign, external_id: externalId } }),
    });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => ({}))) as { errors?: Record<string, string> };
    if (res.status === 422) {
      return { ok: false, errors: data.errors, message: "Bitte prüfen Sie Ihre Angaben." };
    }
  } catch {
    // fall through
  }
  return {
    ok: false,
    message:
      "Ihre Anfrage konnte gerade nicht gesendet werden. Bitte versuchen Sie es erneut oder rufen Sie uns an.",
  };
}
