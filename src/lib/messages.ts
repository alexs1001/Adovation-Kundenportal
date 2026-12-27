import { z } from "zod";

/** Messages from Adovation to clients. Pure rules, no I/O. */

export const MESSAGE_SENDER = "Ankündigung vom Adovation-Team";

export interface MessageView {
  id: string;
  title: string;
  body: string;
  linkLabel: string | null;
  linkUrl: string | null;
  createdAt: string;
}

export const messageSchema = z
  .object({
    title: z.string().trim().min(1, "Bitte einen Titel eintragen").max(120, "Höchstens 120 Zeichen"),
    body: z.string().trim().min(1, "Bitte einen Text eintragen").max(4000, "Höchstens 4000 Zeichen"),
    linkLabel: z.string().trim().max(40, "Höchstens 40 Zeichen"),
    linkUrl: z.string().trim().max(500, "Die Adresse ist zu lang"),
    /** "all" at the time of sending, or chosen clients. */
    audience: z.enum(["all", "some"]),
    clientIds: z.array(z.uuid()).max(500),
  })
  .superRefine((m, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (m.linkLabel && !m.linkUrl) issue("linkUrl", "Wohin soll der Knopf führen?");
    if (m.linkUrl && !m.linkLabel) issue("linkLabel", "Was soll auf dem Knopf stehen?");
    if (m.linkUrl && !linkAddress(m.linkUrl))
      issue("linkUrl", "Bitte eine Webadresse eintragen, z. B. www.adovation.de");
    if (m.audience === "some" && m.clientIds.length === 0)
      issue("clientIds", "Bitte mindestens einen Kunden auswählen");
  });

/** Complete https address of what was typed, e.g. "www.adovation.de/termin". Null if it is none. */
export function linkAddress(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username ? url.href : null;
  } catch {
    return null;
  }
}
