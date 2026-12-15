import type { Json, LeadStatus } from "@/lib/database.types";
import { parseFieldConfig } from "@/lib/field-config";
import { dueReminder, MAX_AGE_HOURS, reminderKindFromNote, type ReminderKind } from "./reminders";

export interface ReminderLeadRow {
  id: string;
  created_at: string;
  status: LeadStatus;
  is_test: boolean;
  name: string | null;
  phone: string | null;
  email: string | null;
  postal_code: string | null;
  fields: Json;
  clients: { name: string; active: boolean; notification_emails: string[]; field_config: Json } | null;
  lead_events: { type: string; note: string | null }[];
}

export interface ReminderJobDeps {
  /** New, non-test leads created in [since, until), with their reminder_sent events. */
  loadCandidates(since: string, until: string): Promise<ReminderLeadRow[]>;
  send(kind: ReminderKind, lead: ReminderLeadRow): Promise<void>;
  record(leadId: string, kind: ReminderKind): Promise<void>;
  log(event: string, data: Record<string, unknown>): void;
}

export interface ReminderJobResult {
  checked: number;
  sent: number;
  failed: number;
}

const asObject = (value: Json): Record<string, Json | undefined> =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

/** Sends due reminders. One failing mail does not stop the others; it is retried on the next run. */
export async function runReminderJob(
  deps: ReminderJobDeps,
  now: Date = new Date(),
): Promise<ReminderJobResult> {
  const since = new Date(now.getTime() - MAX_AGE_HOURS * 3_600_000).toISOString();
  const until = new Date(now.getTime() - 3_600_000).toISOString();
  const rows = await deps.loadCandidates(since, until);

  const result: ReminderJobResult = { checked: rows.length, sent: 0, failed: 0 };
  for (const row of rows) {
    const client = row.clients;
    if (!client?.active || client.notification_emails.length === 0) continue;

    const sent = new Set(
      row.lead_events
        .filter((e) => e.type === "reminder_sent")
        .map((e) => reminderKindFromNote(e.note))
        .filter((k): k is ReminderKind => k !== null),
    );
    const kind = dueReminder(
      {
        createdAt: row.created_at,
        status: row.status,
        isTest: row.is_test,
        fields: asObject(row.fields),
        sent,
      },
      parseFieldConfig(client.field_config),
      now,
    );
    if (!kind) continue;

    try {
      await deps.send(kind, row);
      await deps.record(row.id, kind);
      result.sent += 1;
      deps.log("reminder_sent", { leadId: row.id, kind });
    } catch (error) {
      result.failed += 1;
      deps.log("reminder_failed", { leadId: row.id, kind, error: String(error).slice(0, 300) });
    }
  }
  return result;
}
