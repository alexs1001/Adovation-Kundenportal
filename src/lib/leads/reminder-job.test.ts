import { describe, expect, it, vi } from "vitest";
import { runReminderJob, type ReminderJobDeps, type ReminderLeadRow } from "./reminder-job";
import { REMINDER_NOTES } from "./reminders";

const now = new Date("2026-12-16T12:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

const row = (id: string, hoursAgo: number, over: Partial<ReminderLeadRow> = {}): ReminderLeadRow => ({
  id,
  created_at: ago(hoursAgo),
  status: "new",
  is_test: false,
  name: "Max",
  phone: "0170 1",
  email: null,
  postal_code: null,
  fields: { eigentum: "Eigentümer" },
  clients: { name: "Kunde", active: true, notification_emails: ["kunde@example.de"], field_config: [] },
  lead_events: [],
  ...over,
});

function deps(rows: ReminderLeadRow[], failFor = new Set<string>()) {
  const d = {
    loadCandidates: vi.fn(async () => rows),
    send: vi.fn(async (_kind, lead: ReminderLeadRow) => {
      if (failFor.has(lead.id)) throw new Error("resend down");
    }),
    record: vi.fn(async () => undefined),
    log: vi.fn(),
  } satisfies ReminderJobDeps;
  return d;
}

describe("runReminderJob", () => {
  it("loads leads between 72 and 1 hours old", async () => {
    const d = deps([]);
    await runReminderJob(d, now);
    expect(d.loadCandidates).toHaveBeenCalledWith("2026-12-13T12:00:00.000Z", "2026-12-16T11:00:00.000Z");
  });

  it("sends and records due reminders only", async () => {
    const d = deps([
      row("owner", 2),
      row("old", 30, { lead_events: [{ type: "reminder_sent", note: REMINDER_NOTES.owner_1h }] }),
      row("done", 30, { lead_events: [{ type: "reminder_sent", note: REMINDER_NOTES.followup_24h }] }),
      row("tenant", 3, { fields: { eigentum: "Mieter" } }),
      row("inactive", 30, {
        clients: { name: "x", active: false, notification_emails: ["a@b.de"], field_config: [] },
      }),
      row("no-recipients", 30, {
        clients: { name: "x", active: true, notification_emails: [], field_config: [] },
      }),
    ]);
    const result = await runReminderJob(d, now);
    expect(d.send.mock.calls.map(([kind, lead]) => [kind, lead.id])).toEqual([
      ["owner_1h", "owner"],
      ["followup_24h", "old"],
    ]);
    expect(d.record.mock.calls).toEqual([
      ["owner", "owner_1h"],
      ["old", "followup_24h"],
    ]);
    expect(result).toEqual({ checked: 6, sent: 2, failed: 0 });
  });

  it("keeps going when one mail fails and does not record it", async () => {
    const d = deps([row("a", 30), row("b", 30)], new Set(["a"]));
    const result = await runReminderJob(d, now);
    expect(result).toEqual({ checked: 2, sent: 1, failed: 1 });
    expect(d.record.mock.calls).toEqual([["b", "followup_24h"]]);
    const logged = JSON.stringify(d.log.mock.calls);
    expect(logged).not.toContain("Max");
    expect(logged).not.toContain("0170");
  });
});
