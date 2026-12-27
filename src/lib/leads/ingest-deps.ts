import "server-only";
import { parseServerEnv, publicEnv } from "@/lib/env";
import { sendMail } from "@/lib/mail/resend";
import { actionLinksFor } from "@/lib/mail/action-links";
import { renderLeadNotification } from "@/lib/mail/lead-notification";
import { pushKeysOrNull } from "@/lib/push/config";
import { pushNewLead } from "@/lib/push/notify";
import { createPushDeps } from "@/lib/push/push-deps";
import { createAdminClient } from "@/lib/supabase/admin";
import { toIngestClient, type IngestDeps } from "./ingest";

/** Production wiring for handleLeadSubmission: Supabase (service role) + Resend. */
export function createIngestDeps(): IngestDeps {
  const db = createAdminClient();

  const log: IngestDeps["log"] = (event, data) => {
    console.info(JSON.stringify({ event, ...data }));
  };

  const mailConfig = () => parseServerEnv(process.env, ["RESEND_API_KEY", "ADMIN_BCC_EMAIL", "MAIL_FROM"]);

  return {
    async findClientByKeyHash(hash) {
      const { data, error } = await db
        .from("api_keys")
        .select(
          "id, site_id, revoked_at, clients!inner(id, slug, name, active, notification_emails, field_config)",
        )
        .eq("key_hash", hash)
        .is("revoked_at", null)
        .maybeSingle();
      if (error) throw error;
      if (!data || !data.clients.active) return null;
      return { keyId: data.id, siteId: data.site_id, client: toIngestClient(data.clients) };
    },

    async touchApiKey(keyId) {
      await db.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", keyId);
    },

    async findLeadIdByExternalId(clientId, externalId) {
      const { data, error } = await db
        .from("leads")
        .select("id")
        .eq("client_id", clientId)
        .eq("external_id", externalId)
        .maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    },

    async insertLead(lead) {
      const { data, error } = await db.from("leads").insert(lead).select("*").single();
      if (error) {
        if (error.code === "23505") return null;
        throw error;
      }
      return {
        ...lead,
        id: data.id,
        created_at: data.created_at,
      };
    },

    async hitRateLimit(key, limit, windowSeconds) {
      const { data, error } = await db.rpc("hit_rate_limit", {
        p_key: key,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      });
      if (error) throw error;
      return data;
    },

    async notifyClient(lead, client) {
      if (client.notificationEmails.length === 0) {
        throw new Error("Client has no notification e-mail addresses");
      }
      const env = mailConfig();
      const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
      const { MAIL_LINK_SECRET } = parseServerEnv(process.env, ["MAIL_LINK_SECRET"]);
      const actions = MAIL_LINK_SECRET
        ? actionLinksFor({ id: lead.id, status: "new" }, appUrl, MAIL_LINK_SECRET)
        : [];
      const mail = renderLeadNotification(lead, client.fieldConfig, appUrl, actions);
      await sendMail(
        {
          to: client.notificationEmails,
          bcc: [env.ADMIN_BCC_EMAIL],
          ...mail,
          idempotencyKey: `lead-notification-${lead.id}`,
        },
        env.RESEND_API_KEY,
        env.MAIL_FROM,
      );
      await db.from("lead_events").insert({
        lead_id: lead.id,
        type: "email_sent",
        note: `Benachrichtigung an ${client.notificationEmails.length} Empfänger gesendet`,
      });
    },

    async pushLead(lead, client) {
      const keys = pushKeysOrNull();
      if (!keys) return;
      await pushNewLead(lead, client, publicEnv().NEXT_PUBLIC_APP_URL, createPushDeps(keys));
    },

    async warnAdmin(subject, text) {
      const env = mailConfig();
      await sendMail(
        { to: [env.ADMIN_BCC_EMAIL], subject, text, html: `<p>${text.replace(/[<>&]/g, "")}</p>` },
        env.RESEND_API_KEY,
        env.MAIL_FROM,
      );
    },

    log,
  };
}
