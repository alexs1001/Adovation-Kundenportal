import "server-only";
import { parseServerEnv, publicEnv } from "@/lib/env";
import { parseFieldConfig } from "@/lib/field-config";
import { actionLinksFor } from "@/lib/mail/action-links";
import { sendMail } from "@/lib/mail/resend";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ReminderJobDeps, ReminderLeadRow } from "./reminder-job";
import { REMINDER_NOTES, renderReminder } from "./reminders";

/** Production wiring for runReminderJob: Supabase (service role) + Resend. */
export function createReminderDeps(): ReminderJobDeps {
  const db = createAdminClient();
  const env = parseServerEnv(process.env, [
    "RESEND_API_KEY",
    "ADMIN_BCC_EMAIL",
    "MAIL_FROM",
    "MAIL_LINK_SECRET",
  ]);
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;

  return {
    async loadCandidates(since, until) {
      const { data, error } = await db
        .from("leads")
        .select(
          "id, created_at, status, is_test, name, phone, email, postal_code, fields, clients(name, active, notification_emails, field_config), lead_events(type, note)",
        )
        .eq("status", "new")
        .eq("is_test", false)
        .gte("created_at", since)
        .lt("created_at", until)
        .eq("lead_events.type", "reminder_sent")
        .order("created_at")
        .limit(500);
      if (error) throw error;
      return data as ReminderLeadRow[];
    },

    async send(kind, lead) {
      const client = lead.clients!;
      const fields =
        lead.fields && typeof lead.fields === "object" && !Array.isArray(lead.fields)
          ? (lead.fields as Record<string, string | number>)
          : {};
      const actions = env.MAIL_LINK_SECRET
        ? actionLinksFor({ id: lead.id, status: lead.status }, appUrl, env.MAIL_LINK_SECRET)
        : [];
      const mail = renderReminder(
        kind,
        {
          id: lead.id,
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          postal_code: lead.postal_code,
          fields,
        },
        parseFieldConfig(client.field_config),
        appUrl,
        actions,
      );
      await sendMail(
        {
          to: client.notification_emails,
          bcc: [env.ADMIN_BCC_EMAIL],
          ...mail,
          idempotencyKey: `reminder-${kind}-${lead.id}`,
        },
        env.RESEND_API_KEY,
        env.MAIL_FROM,
      );
    },

    async record(leadId, kind) {
      const { error } = await db
        .from("lead_events")
        .insert({ lead_id: leadId, type: "reminder_sent", note: REMINDER_NOTES[kind] });
      if (error) throw error;
    },

    log(event, data) {
      console.info(JSON.stringify({ event, ...data }));
    },
  };
}
