"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isProtectedAccount } from "@/lib/admin-queries";
import { deleteClient, type DeleteClientDeps } from "@/lib/admin/delete-client";
import { generateApiKey } from "@/lib/api-keys";
import { requireAdmin } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { publicEnv } from "@/lib/env";
import { fieldConfigSchema } from "@/lib/field-config";
import { inviteErrorResult } from "@/lib/invite-errors";
import { mailConfigOrNull } from "@/lib/mail/config";
import { escapeHtml } from "@/lib/mail/escape";
import { sendMail } from "@/lib/mail/resend";
import { allowRequest } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { generateSiteId, parseDomainList } from "@/lib/tracking/sites";

export interface FormState {
  error?: string;
  fieldErrors?: Record<string, string>;
  ok?: boolean;
}

const uuid = z.uuid();

const emailList = z
  .string()
  .transform((v) =>
    v
      .split(/[\s,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  )
  .pipe(z.array(z.email("Ungültige E-Mail-Adresse")).max(10, "Höchstens 10 Empfänger"));

const clientSchema = z.object({
  name: z.string().trim().min(2, "Name fehlt").max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Nur Kleinbuchstaben, Ziffern und Bindestriche")
    .max(60),
  notification_emails: emailList,
  field_config: z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v || "[]") as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Formularfelder konnten nicht gelesen werden" });
        return z.NEVER;
      }
    })
    .pipe(fieldConfigSchema),
  active: z.boolean(),
  show_reports: z.boolean(),
  show_performance: z.boolean(),
});

function readClientForm(formData: FormData) {
  return clientSchema.safeParse({
    name: formData.get("name") ?? "",
    slug: formData.get("slug") ?? "",
    notification_emails: formData.get("notification_emails") ?? "",
    field_config: formData.get("field_config") ?? "[]",
    active: formData.get("active") === "on",
    show_reports: formData.get("show_reports") === "on",
    show_performance: formData.get("show_performance") === "on",
  });
}

function toFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    // Field config issues point at one row; say which one.
    const row =
      key === "field_config" && typeof issue.path[1] === "number" ? `Feld ${issue.path[1] + 1}: ` : "";
    out[key] ??= row + issue.message;
  }
  return out;
}

export async function createClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = readClientForm(formData);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").insert(parsed.data).select("id").single();
  if (error) {
    return error.code === "23505"
      ? { fieldErrors: { slug: "Diese Kennung ist schon vergeben" } }
      : { error: "Kunde konnte nicht angelegt werden." };
  }
  revalidatePath("/admin");
  redirect(`/admin/clients/${data.id}`);
}

export async function updateClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = uuid.safeParse(formData.get("id"));
  const parsed = readClientForm(formData);
  if (!id.success) return { error: "Unbekannter Kunde." };
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("clients").update(parsed.data).eq("id", id.data);
  if (error) {
    return error.code === "23505"
      ? { fieldErrors: { slug: "Diese Kennung ist schon vergeben" } }
      : { error: "Änderungen konnten nicht gespeichert werden." };
  }
  revalidatePath(`/admin/clients/${id.data}`);
  revalidatePath("/admin");
  return { ok: true };
}

export interface KeyState {
  error?: string;
  plainKey?: string;
}

export async function createApiKeyAction(_prev: KeyState, formData: FormData): Promise<KeyState> {
  await requireAdmin();
  const clientId = uuid.safeParse(formData.get("clientId"));
  const label = z
    .string()
    .trim()
    .max(80)
    .safeParse(formData.get("label") ?? "");
  if (!clientId.success || !label.success) return { error: "Ungültige Eingabe." };

  const key = generateApiKey();
  const supabase = await createClient();
  const { error } = await supabase.from("api_keys").insert({
    client_id: clientId.data,
    key_hash: key.hash,
    key_prefix: key.prefix,
    label: label.data || null,
  });
  if (error) return { error: "Schlüssel konnte nicht erzeugt werden." };

  revalidatePath(`/admin/clients/${clientId.data}`);
  // The plain key is returned exactly once and never stored.
  return { plainKey: key.plain };
}

export async function revokeApiKeyAction(formData: FormData) {
  await requireAdmin();
  const keyId = uuid.parse(formData.get("keyId"));
  const clientId = uuid.parse(formData.get("clientId"));
  const supabase = await createClient();
  await supabase
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", keyId)
    .is("revoked_at", null);
  revalidatePath(`/admin/clients/${clientId}`);
}

const inviteSchema = z.object({
  email: z.email("Ungültige E-Mail-Adresse").max(254),
  full_name: z.string().trim().max(120),
  role: z.enum(["client", "admin"]),
  clientId: z.uuid().nullable(),
});

export async function inviteUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = inviteSchema.safeParse({
    email: String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
    full_name: formData.get("full_name") ?? "",
    role: formData.get("role") ?? "client",
    clientId: formData.get("clientId") || null,
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const { email, full_name, role, clientId } = parsed.data;
  if (role === "client" && !clientId) return { error: "Kunde fehlt." };

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${publicEnv().NEXT_PUBLIC_APP_URL}/auth/confirm`,
    data: { full_name },
  });
  if (error || !data.user) {
    const result = inviteErrorResult(error);
    if ("field" in result) return { fieldErrors: { [result.field]: result.message } };
    console.error(
      JSON.stringify({ event: "invite_failed", code: error?.code ?? null, status: error?.status ?? null }),
    );
    return { error: result.message };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: data.user.id,
    role,
    client_id: role === "client" ? clientId : null,
    full_name: full_name || null,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: "Zugang konnte nicht angelegt werden." };
  }

  revalidatePath(clientId ? `/admin/clients/${clientId}` : "/admin");
  return { ok: true };
}

export async function removeUserAction(formData: FormData) {
  const session = await requireAdmin();
  const userId = uuid.parse(formData.get("userId"));
  const rawBack = String(formData.get("back") ?? "");
  const back = /^\/admin(\/clients\/[0-9a-f-]{36})?$/.test(rawBack) ? rawBack : "/admin";
  if (userId === session.userId) redirect(back);
  // The owner's login can never be removed (also enforced by a database trigger).
  if (await isProtectedAccount(userId)) redirect(`${back}?zugang=geschuetzt`);
  // Deleting the auth user cascades to profiles; history entries keep actor = null.
  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  if (error) {
    console.error(JSON.stringify({ event: "user_remove_failed", code: error.code ?? null }));
    redirect(`${back}?zugang=fehler`);
  }
  revalidatePath(back);
  redirect(back);
}

/** Löschkonzept: remove every lead (and history) of one client. */
export async function deleteClientLeadsAction(formData: FormData) {
  await requireAdmin();
  const clientId = uuid.parse(formData.get("clientId"));
  const confirmation = String(formData.get("confirmation") ?? "").trim();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("slug").eq("id", clientId).single();
  if (!client || confirmation !== client.slug) {
    redirect(`/admin/clients/${clientId}?purge=confirm`);
  }
  const { error } = await supabase.from("leads").delete().eq("client_id", clientId);
  redirect(`/admin/clients/${clientId}?purge=${error ? "failed" : "done"}`);
}

/** Sends a short test mail to the signed-in admin, to check the Resend setup end to end. */
export async function sendTestMailAction(): Promise<FormState> {
  const session = await requireAdmin();
  if (!session.email) return { error: "Ihr Zugang hat keine E-Mail-Adresse." };
  const config = mailConfigOrNull();
  if (!config) return { error: "Der Mailversand ist noch nicht eingerichtet." };
  if (!(await allowRequest("test-mail", session.userId, 5, 3600))) {
    return { error: "Zu viele Testmails. Bitte in einer Stunde erneut versuchen." };
  }

  const text = [
    "Hallo,",
    "",
    `dies ist eine Testmail aus dem ${BRAND.name}.`,
    "Wenn sie angekommen ist, funktioniert der Versand der Lead-Benachrichtigungen.",
    "",
    "Viele Grüße",
    "Adovation Lead System",
  ].join("\n");
  try {
    await sendMail(
      {
        to: [session.email],
        subject: `Testmail aus dem ${BRAND.name}`,
        text,
        html: text
          .split("\n")
          .map((line) => (line ? `<p style="margin:0 0 4px">${escapeHtml(line)}</p>` : "<br>"))
          .join(""),
      },
      config.RESEND_API_KEY,
      config.MAIL_FROM,
    );
  } catch (error) {
    console.error(JSON.stringify({ event: "test_mail_failed", error: String(error).slice(0, 300) }));
    return {
      error:
        "Die Testmail konnte nicht verschickt werden. Meist ist die Domain bei Resend noch nicht bestätigt oder der API-Schlüssel falsch.",
    };
  }
  return { ok: true };
}

/** Remove a client with its logins, leads, history and landing page keys. */
export async function deleteClientAction(formData: FormData) {
  const session = await requireAdmin();
  const clientId = uuid.parse(formData.get("clientId"));
  const supabase = await createClient();
  const admin = createAdminClient();

  const deps: DeleteClientDeps = {
    async findClient(id) {
      const { data } = await supabase.from("clients").select("slug").eq("id", id).maybeSingle();
      return data;
    },
    async listMembers(id) {
      const { data, error } = await supabase.from("profiles").select("id, role").eq("client_id", id);
      if (error) throw error;
      return (data ?? []).map((p) => ({ id: p.id, role: p.role === "admin" ? "admin" : "client" }));
    },
    async deleteUser(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw error;
    },
    async detachAdmin(userId) {
      const { error } = await supabase.from("profiles").update({ client_id: null }).eq("id", userId);
      if (error) throw error;
    },
    async deleteLeads(id) {
      const { error } = await supabase.from("leads").delete().eq("client_id", id);
      if (error) throw error;
    },
    async deleteClientRow(id) {
      const { data, error } = await supabase.from("clients").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("client not deleted");
    },
  };

  const result = await deleteClient(deps, {
    clientId,
    confirmation: String(formData.get("confirmation") ?? ""),
    currentUserId: session.userId,
  });
  if (!result.ok) {
    if (result.reason === "not_found") redirect("/admin");
    if (result.reason === "failed")
      console.error(JSON.stringify({ event: "client_delete_failed", step: result.step }));
    redirect(`/admin/clients/${clientId}?remove=${result.reason}`);
  }
  revalidatePath("/admin");
  revalidatePath("/leads");
  redirect("/admin?kunde=geloescht");
}

// ---------------------------------------------------------------------------
// Page performance: tracked sites per client
// ---------------------------------------------------------------------------

function readDomains(formData: FormData): { domains: string[] } | { error: string } {
  const { domains, invalid } = parseDomainList(String(formData.get("domains") ?? ""));
  if (invalid.length > 0) {
    return { error: `Keine gültige Domain: ${invalid.slice(0, 3).join(", ")}` };
  }
  if (domains.length > 10) return { error: "Höchstens 10 Domains pro Seite." };
  return { domains };
}

export async function createTrackingSiteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const clientId = uuid.safeParse(formData.get("clientId"));
  const label = z
    .string()
    .trim()
    .max(80)
    .safeParse(formData.get("label") ?? "");
  if (!clientId.success || !label.success) return { error: "Ungültige Eingabe." };
  const domains = readDomains(formData);
  if ("error" in domains) return { fieldErrors: { domains: domains.error } };

  const supabase = await createClient();
  const { data: client } = await supabase
    .from("clients")
    .select("slug")
    .eq("id", clientId.data)
    .maybeSingle();
  if (!client) return { error: "Unbekannter Kunde." };

  // A collision of the random suffix is practically impossible; one retry covers it anyway.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await supabase.from("tracking_sites").insert({
      client_id: clientId.data,
      site_id: generateSiteId(client.slug),
      label: label.data,
      domains: domains.domains,
    });
    if (!error) {
      revalidatePath(`/admin/clients/${clientId.data}`);
      return { ok: true };
    }
    if (error.code !== "23505") break;
  }
  return { error: "Seite konnte nicht angelegt werden." };
}

export async function updateTrackingSiteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = uuid.safeParse(formData.get("id"));
  const clientId = uuid.safeParse(formData.get("clientId"));
  const label = z
    .string()
    .trim()
    .max(80)
    .safeParse(formData.get("label") ?? "");
  if (!id.success || !clientId.success || !label.success) return { error: "Ungültige Eingabe." };
  const domains = readDomains(formData);
  if ("error" in domains) return { fieldErrors: { domains: domains.error } };

  const supabase = await createClient();
  const { error } = await supabase
    .from("tracking_sites")
    .update({ label: label.data, domains: domains.domains })
    .eq("id", id.data)
    .eq("client_id", clientId.data);
  if (error) return { error: "Änderungen konnten nicht gespeichert werden." };
  revalidatePath(`/admin/clients/${clientId.data}`);
  return { ok: true };
}

/** Deletes a tracked site with all its recorded visits. */
export async function deleteTrackingSiteAction(formData: FormData) {
  await requireAdmin();
  const id = uuid.parse(formData.get("id"));
  const clientId = uuid.parse(formData.get("clientId"));
  const supabase = await createClient();
  await supabase.from("tracking_sites").delete().eq("id", id).eq("client_id", clientId);
  revalidatePath(`/admin/clients/${clientId}`);
}
