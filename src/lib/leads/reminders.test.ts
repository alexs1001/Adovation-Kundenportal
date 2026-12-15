import { describe, expect, it } from "vitest";
import type { FieldConfig } from "@/lib/field-config";
import {
  dueReminder,
  isOwnerLead,
  REMINDER_NOTES,
  reminderKindFromNote,
  renderReminder,
  type ReminderCandidate,
} from "./reminders";

const config: FieldConfig = [
  { key: "eigentum", label: "Eigentumsverhältnis", type: "text", required: false },
];
const now = new Date("2026-12-16T12:00:00Z");
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
const lead = (hoursAgo: number, over: Partial<ReminderCandidate> = {}): ReminderCandidate => ({
  createdAt: ago(hoursAgo),
  status: "new",
  isTest: false,
  fields: { eigentum: "Eigentümer" },
  sent: new Set(),
  ...over,
});

describe("isOwnerLead", () => {
  it("recognises owners by key or label", () => {
    expect(isOwnerLead({ eigentum: "Eigentümer" }, [])).toBe(true);
    expect(isOwnerLead({ besitz: "eigentümerin" }, [{ ...config[0], key: "besitz" }])).toBe(true);
    expect(isOwnerLead({ eigentum: "Mieter" }, config)).toBe(false);
    expect(isOwnerLead({ problem: "Eigentümer fragt" }, config)).toBe(false);
    expect(isOwnerLead({}, config)).toBe(false);
  });
});

describe("dueReminder", () => {
  it("waits during the first hour", () => {
    expect(dueReminder(lead(0.5), config, now)).toBeNull();
  });

  it("reminds about owners after one hour, once", () => {
    expect(dueReminder(lead(1.5), config, now)).toBe("owner_1h");
    expect(dueReminder(lead(1.5, { sent: new Set(["owner_1h"]) }), config, now)).toBeNull();
  });

  it("does not send the 1-hour reminder for non-owners", () => {
    expect(dueReminder(lead(5, { fields: { eigentum: "Mieter" } }), config, now)).toBeNull();
  });

  it("follows up on every lead after 24 hours, once", () => {
    expect(dueReminder(lead(25, { fields: {} }), config, now)).toBe("followup_24h");
    expect(dueReminder(lead(25, { sent: new Set(["owner_1h"]) }), config, now)).toBe("followup_24h");
    expect(dueReminder(lead(25, { sent: new Set(["followup_24h"]) }), config, now)).toBeNull();
  });

  it("skips handled, test and old leads", () => {
    expect(dueReminder(lead(2, { status: "contacted" }), config, now)).toBeNull();
    expect(dueReminder(lead(2, { isTest: true }), config, now)).toBeNull();
    expect(dueReminder(lead(80), config, now)).toBeNull();
  });
});

describe("reminder notes", () => {
  it("map back to their kind", () => {
    expect(reminderKindFromNote(REMINDER_NOTES.owner_1h)).toBe("owner_1h");
    expect(reminderKindFromNote(REMINDER_NOTES.followup_24h)).toBe("followup_24h");
    expect(reminderKindFromNote("etwas anderes")).toBeNull();
    expect(reminderKindFromNote(null)).toBeNull();
  });
});

describe("renderReminder", () => {
  const data = {
    id: "abc",
    name: "Max <Muster>",
    phone: "0170 1",
    email: null,
    postal_code: "63128",
    fields: { eigentum: "Eigentümer" },
  };

  it("renders details, portal link and status links", () => {
    const mail = renderReminder("owner_1h", data, config, "https://p.example", [
      { label: "Kontaktiert", url: "https://p.example/l/t1" },
    ]);
    expect(mail.subject).toBe("Erinnerung: Eigentümer-Lead wartet auf Ihren Anruf");
    expect(mail.text).toContain("Eigentumsverhältnis: Eigentümer");
    expect(mail.text).toContain("Lead im Portal öffnen: https://p.example/leads/abc");
    expect(mail.text).toContain("Kontaktiert: https://p.example/l/t1");
    expect(mail.html).toContain("Max &lt;Muster&gt;");
  });

  it("uses the follow-up wording after 24 hours", () => {
    const mail = renderReminder("followup_24h", data, config, "https://p.example");
    expect(mail.subject).toBe("Nachfrage: Wurde der Lead schon kontaktiert?");
    expect(mail.text).toContain("steht im Portal noch auf „Neu“");
  });
});
