"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { generateApiKey } from "@/lib/api-keys";
import { requireAdmin } from "@/lib/auth";
import type { SiteKind } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { generateSiteId, parseDomainList, parsePageAddress } from "@/lib/tracking/sites";
import type { FormState } from "./actions";

/** Campaigns, landing pages, websites and their keys. Row level security lets only admins write. */

const uuid = z.uuid();
const nameSchema = z.string().trim().min(1, "Bitte einen Namen eintragen").max(80, "Höchstens 80 Zeichen");

const clientPath = (clientId: string) => `/admin/clients/${clientId}`;
/** Everything below one client: lists, campaign and connection pages show the same data. */
const refreshClient = (clientId: string) => revalidatePath(clientPath(clientId), "layout");

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");
const firstIssue = (error: z.ZodError) => error.issues[0]!.message;

export async function createCampaignAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const clientId = uuid.safeParse(formData.get("clientId"));
  const name = nameSchema.safeParse(text(formData, "name"));
  if (!clientId.success) return { error: "Unbekannter Kunde." };
  if (!name.success) return { fieldErrors: { name: firstIssue(name.error) } };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .insert({ client_id: clientId.data, name: name.data })
    .select("id")
    .single();
  if (error) return { error: "Die Kampagne konnte nicht angelegt werden." };
  refreshClient(clientId.data);
  redirect(`${clientPath(clientId.data)}/campaigns/${data.id}`);
}

export async function renameCampaignAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = uuid.safeParse(formData.get("id"));
  const clientId = uuid.safeParse(formData.get("clientId"));
  const name = nameSchema.safeParse(text(formData, "name"));
  if (!id.success || !clientId.success) return { error: "Unbekannte Kampagne." };
  if (!name.success) return { fieldErrors: { name: firstIssue(name.error) } };

  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").update({ name: name.data }).eq("id", id.data);
  if (error) return { error: "Der Name konnte nicht gespeichert werden." };
  refreshClient(clientId.data);
  return { ok: true };
}

/** Ends a campaign or starts it again. Its figures stay either way. */
export async function endCampaignAction(formData: FormData) {
  await requireAdmin();
  const id = uuid.parse(formData.get("id"));
  const clientId = uuid.parse(formData.get("clientId"));
  const ended = formData.get("ended") === "true";
  const supabase = await createClient();
  const { error } = await supabase
    .from("campaigns")
    .update({ ended_at: ended ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw error;
  refreshClient(clientId);
}

/** Only empty campaigns can be deleted; the database refuses while there are landing pages. */
export async function deleteCampaignAction(formData: FormData) {
  await requireAdmin();
  const id = uuid.parse(formData.get("id"));
  const clientId = uuid.parse(formData.get("clientId"));
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").delete().eq("id", id);
  if (error) throw error;
  refreshClient(clientId);
  redirect(`${clientPath(clientId)}/campaigns`);
}

const ADDRESS_ERROR = "Bitte die Adresse der Seite eintragen, z. B. www.beispiel.de/keller";

/** Adds a landing page to a campaign, or a website if no campaign is given, and opens its setup. */
export async function createSiteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const clientId = uuid.safeParse(formData.get("clientId"));
  const campaignId = uuid.nullable().safeParse(formData.get("campaignId") || null);
  const label = nameSchema.safeParse(text(formData, "label"));
  const address = parsePageAddress(text(formData, "address"));
  if (!clientId.success || !campaignId.success) return { error: "Ungültige Eingabe." };
  const fieldErrors: Record<string, string> = {};
  if (!label.success) fieldErrors.label = firstIssue(label.error);
  if (!address) fieldErrors.address = ADDRESS_ERROR;
  if (!label.success || !address) return { fieldErrors };

  const supabase = await createClient();
  const { data: client } = await supabase
    .from("clients")
    .select("slug")
    .eq("id", clientId.data)
    .maybeSingle();
  if (!client) return { error: "Unbekannter Kunde." };

  const kind: SiteKind = campaignId.data ? "landing_page" : "website";
  // A collision of the random suffix is practically impossible; one retry covers it anyway.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase
      .from("tracking_sites")
      .insert({
        client_id: clientId.data,
        site_id: generateSiteId(client.slug),
        label: label.data,
        kind,
        campaign_id: campaignId.data,
        domains: [address.domain],
        // A website is always the whole domain.
        path: kind === "website" ? "/" : address.path,
      })
      .select("id")
      .single();
    if (data) {
      refreshClient(clientId.data);
      redirect(`${clientPath(clientId.data)}/sites/${data.id}`);
    }
    if (error.code !== "23505") break;
  }
  return { error: "Die Seite konnte nicht angelegt werden." };
}

export async function updateSiteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = uuid.safeParse(formData.get("id"));
  const clientId = uuid.safeParse(formData.get("clientId"));
  const campaignId = uuid.nullable().safeParse(formData.get("campaignId") || null);
  const label = nameSchema.safeParse(text(formData, "label"));
  const address = parsePageAddress(text(formData, "address"));
  const more = parseDomainList(text(formData, "domains"));
  if (!id.success || !clientId.success || !campaignId.success) return { error: "Ungültige Eingabe." };

  const fieldErrors: Record<string, string> = {};
  if (!label.success) fieldErrors.label = firstIssue(label.error);
  if (!address) fieldErrors.address = ADDRESS_ERROR;
  if (more.invalid.length > 0) {
    fieldErrors.domains = `Keine gültige Adresse: ${more.invalid.slice(0, 3).join(", ")}`;
  } else if (more.domains.length > 9) fieldErrors.domains = "Höchstens 9 weitere Adressen.";
  if (!label.success || !address || Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase
    .from("tracking_sites")
    .update({
      label: label.data,
      // The first domain is the address of the page.
      domains: [address.domain, ...more.domains.filter((d) => d !== address.domain)],
      ...(campaignId.data ? { campaign_id: campaignId.data, path: address.path } : {}),
    })
    .eq("id", id.data)
    .eq("client_id", clientId.data);
  if (error) return { error: "Die Änderungen konnten nicht gespeichert werden." };
  refreshClient(clientId.data);
  return { ok: true };
}

/** Deletes a page with all its counted visits. Its leads stay, its keys stop working. */
export async function deleteSiteAction(formData: FormData) {
  await requireAdmin();
  const id = uuid.parse(formData.get("id"));
  const clientId = uuid.parse(formData.get("clientId"));
  const supabase = await createClient();
  const { data: site } = await supabase
    .from("tracking_sites")
    .select("campaign_id")
    .eq("id", id)
    .eq("client_id", clientId)
    .maybeSingle();
  if (site) {
    const { error: keyError } = await supabase
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("site_id", id)
      .is("revoked_at", null);
    if (keyError) throw keyError;
    const { error } = await supabase.from("tracking_sites").delete().eq("id", id);
    if (error) throw error;
  }
  refreshClient(clientId);
  redirect(
    site?.campaign_id
      ? `${clientPath(clientId)}/campaigns/${site.campaign_id}`
      : `${clientPath(clientId)}/website`,
  );
}

export interface KeyState {
  error?: string;
  plainKey?: string;
}

/** Creates the secret key of a page. The page's name labels it. */
export async function createApiKeyAction(_prev: KeyState, formData: FormData): Promise<KeyState> {
  await requireAdmin();
  const siteId = uuid.safeParse(formData.get("siteId"));
  if (!siteId.success) return { error: "Ungültige Eingabe." };

  const supabase = await createClient();
  const { data: site } = await supabase
    .from("tracking_sites")
    .select("client_id, label")
    .eq("id", siteId.data)
    .maybeSingle();
  if (!site) return { error: "Unbekannte Seite." };

  const key = generateApiKey();
  const { error } = await supabase.from("api_keys").insert({
    client_id: site.client_id,
    site_id: siteId.data,
    key_hash: key.hash,
    key_prefix: key.prefix,
    label: site.label || null,
  });
  if (error) return { error: "Der Schlüssel konnte nicht erzeugt werden." };

  refreshClient(site.client_id);
  // The plain key is returned exactly once and never stored.
  return { plainKey: key.plain };
}

export async function revokeApiKeyAction(formData: FormData) {
  await requireAdmin();
  const keyId = uuid.parse(formData.get("keyId"));
  const clientId = uuid.parse(formData.get("clientId"));
  const supabase = await createClient();
  const { error } = await supabase
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", keyId)
    .is("revoked_at", null);
  if (error) throw error;
  refreshClient(clientId);
}

/** Older keys belong to no page yet. From then on their leads count for the chosen one. */
export async function assignApiKeyAction(formData: FormData) {
  await requireAdmin();
  const keyId = uuid.parse(formData.get("keyId"));
  const clientId = uuid.parse(formData.get("clientId"));
  const siteId = uuid.parse(formData.get("siteId"));
  const supabase = await createClient();
  const { error } = await supabase
    .from("api_keys")
    .update({ site_id: siteId })
    .eq("id", keyId)
    .eq("client_id", clientId);
  if (error) throw error;
  refreshClient(clientId);
}
