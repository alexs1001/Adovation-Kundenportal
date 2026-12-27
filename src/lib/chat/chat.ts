import type { ChatSide } from "@/lib/database.types";

/** Chat between Adovation and a client. Pure rules and shapes, no I/O; used by server and browser. */

export const CHAT_EMOJIS = ["👍", "❤️", "😂", "🎉", "✅", "👀"] as const;
export const BODY_MAX = 4000;
export const CHANNEL_NAME_MAX = 40;
/** Messages loaded at once; older ones on request. */
export const PAGE_SIZE = 50;
/** Vercel accepts requests up to 4.5 MB; photos are made smaller before (prepare-image.ts). */
export const FILE_MAX = 4 * 1024 * 1024;

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const FILE_ACCEPT = `image/*,application/pdf,.pdf,.docx,.xlsx,${DOCX},${XLSX}`;

export interface ChatChannel {
  id: string;
  clientId: string;
  clientName: string;
  name: string;
  isDefault: boolean;
  archived: boolean;
  version: number;
  last: { at: string; author: string; text: string } | null;
  unread: number;
  /** Everything up to here was read by this user, or by someone on the other side. */
  ownReadAt: string;
  otherReadAt: string | null;
}

export interface ChatMessage {
  id: string;
  author: string;
  side: ChatSide;
  own: boolean;
  body: string;
  createdAt: string;
  edited: boolean;
  deleted: boolean;
  replyTo: { id: string; author: string; text: string } | null;
  file: { name: string; type: string; size: number } | null;
  reactions: { emoji: string; count: number; own: boolean }[];
}

export const isImage = (type: string) => type.startsWith("image/");

/** One line for lists, quotes and mails. */
export function previewText(
  message: { body: string; fileName: string | null; deleted?: boolean },
  max = 120,
): string {
  if (message.deleted) return "Nachricht gelöscht";
  const text = message.body.replace(/\s+/g, " ").trim();
  if (!text) return message.fileName ? `Datei: ${message.fileName}` : "";
  const chars = [...text];
  return chars.length > max
    ? `${chars
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`
    : text;
}

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((b, i) => bytes[offset + i] === b);

/** Type by content, never by what the browser claims. Null if it is not allowed. */
export function detectFileType(bytes: Uint8Array, name: string): string | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8))
    return "image/webp";
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  // Office files are ZIP archives; the ending tells them apart. They are only ever downloaded.
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    if (/\.docx$/i.test(name)) return DOCX;
    if (/\.xlsx$/i.test(name)) return XLSX;
  }
  return null;
}

/** File name without path and control characters, at most 200 characters, ending kept. */
export function cleanFileName(name: string): string {
  const base = name
    .replace(/^.*[/\\]/, "")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim();
  if (!base) return "Datei";
  if (base.length <= 200) return base;
  const ending = /\.[a-z0-9]{1,8}$/i.exec(base)?.[0] ?? "";
  return base.slice(0, 200 - ending.length) + ending;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}

/** Text split into plain parts and web addresses. Only http(s) ever becomes a link. */
export function linkParts(text: string): { text: string; href: string | null }[] {
  const parts: { text: string; href: string | null }[] = [];
  let end = 0;
  for (const match of text.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"]+/gi)) {
    // Punctuation at the end belongs to the sentence, a closing bracket only to an open one.
    let url = match[0].replace(/[.,;:!?'“”»]+$/, "");
    if (url.endsWith(")") && !url.includes("(")) url = url.slice(0, -1);
    const href = /^www\./i.test(url) ? `https://${url}` : url;
    if (!URL.canParse(href)) continue;
    if (match.index > end) parts.push({ text: text.slice(end, match.index), href: null });
    parts.push({ text: url, href });
    end = match.index + url.length;
  }
  if (end < text.length) parts.push({ text: text.slice(end), href: null });
  return parts;
}

/** The newest page replaces what it covers; older messages loaded before stay. */
export function mergeMessages(current: ChatMessage[], latest: ChatMessage[]): ChatMessage[] {
  const first = latest[0];
  if (!first) return latest;
  return [...current.filter((m) => m.createdAt < first.createdAt), ...latest];
}

const berlinDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
const dayLabel = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const dayLabelYear = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const clock = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  minute: "2-digit",
});
const shortDate = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
});

export const formatClock = (iso: string) => clock.format(new Date(iso));

/** "Heute", "Gestern", "Montag, 3. März", with the year once it is another one. */
export function formatDay(iso: string, now: Date): string {
  const day = berlinDay.format(new Date(iso));
  const today = berlinDay.format(now);
  if (day === today) return "Heute";
  const dayBefore = new Date(`${today}T12:00:00Z`);
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
  if (day === dayBefore.toISOString().slice(0, 10)) return "Gestern";
  return (day.slice(0, 4) === today.slice(0, 4) ? dayLabel : dayLabelYear).format(new Date(iso));
}

/** Time today, else the date; for the list of chats. */
export const formatShort = (iso: string, now: Date) =>
  berlinDay.format(new Date(iso)) === berlinDay.format(now)
    ? formatClock(iso)
    : shortDate.format(new Date(iso));

const GROUP_MS = 5 * 60_000;

/** What stands above a message: a day, the mark for new ones, and whether its author is repeated. */
export function layoutMessages(messages: ChatMessage[], unreadSince: string | null) {
  let newShown = false;
  return messages.map((message, i) => {
    const previous = messages[i - 1];
    const newDay =
      !previous ||
      berlinDay.format(new Date(previous.createdAt)) !== berlinDay.format(new Date(message.createdAt));
    const firstNew = !newShown && unreadSince !== null && !message.own && message.createdAt > unreadSince;
    newShown ||= firstNew;
    const continued =
      !newDay &&
      !firstNew &&
      !message.replyTo &&
      previous.author === message.author &&
      previous.side === message.side &&
      Date.parse(message.createdAt) - Date.parse(previous.createdAt) < GROUP_MS;
    return { message, newDay, firstNew, continued };
  });
}

export interface ChatClient {
  id: string;
  name: string;
  unread: number;
  last: ChatChannel["last"];
  channels: ChatChannel[];
}

/** Channels in fixed order: the first one of the client, then by name, archived ones last. */
export function sortChannels(channels: ChatChannel[]): ChatChannel[] {
  return [...channels].sort(
    (a, b) =>
      Number(a.archived) - Number(b.archived) ||
      Number(b.isDefault) - Number(a.isDefault) ||
      a.name.localeCompare(b.name, "de"),
  );
}

/** One entry per client for the team, latest conversation first, then by name. */
export function groupByClient(channels: ChatChannel[]): ChatClient[] {
  const clients = new Map<string, ChatClient>();
  for (const c of channels) {
    const entry = clients.get(c.clientId) ?? {
      id: c.clientId,
      name: c.clientName,
      unread: 0,
      last: null,
      channels: [],
    };
    entry.unread += c.unread;
    if (c.last && (!entry.last || c.last.at > entry.last.at)) entry.last = c.last;
    entry.channels.push(c);
    clients.set(c.clientId, entry);
  }
  return [...clients.values()]
    .map((c) => ({ ...c, channels: sortChannels(c.channels) }))
    .sort((a, b) => {
      if (a.last && b.last) return a.last.at < b.last.at ? 1 : -1;
      return Number(!a.last) - Number(!b.last) || a.name.localeCompare(b.name, "de");
    });
}

export const totalUnread = (channels: ChatChannel[]) => channels.reduce((sum, c) => sum + c.unread, 0);

/** Wait before asking for news again: quick in a lively chat, slower once nobody writes. */
export function syncDelay(msSinceActivity: number): number {
  if (msSinceActivity < 2 * 60_000) return 3_000;
  return msSinceActivity < 15 * 60_000 ? 8_000 : 20_000;
}
