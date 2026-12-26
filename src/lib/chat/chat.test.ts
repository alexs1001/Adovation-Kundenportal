import { describe, expect, it } from "vitest";
import {
  cleanFileName,
  detectFileType,
  formatDay,
  groupByClient,
  layoutMessages,
  linkParts,
  mergeMessages,
  previewText,
  sortChannels,
  type ChatChannel,
  type ChatMessage,
} from "./chat";

const message = (id: string, createdAt: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  author: "Alex",
  side: "team",
  own: false,
  body: id,
  createdAt,
  edited: false,
  deleted: false,
  replyTo: null,
  file: null,
  reactions: [],
  ...extra,
});
const channel = (id: string, extra: Partial<ChatChannel> = {}): ChatChannel => ({
  id,
  clientId: "a",
  clientName: "Firma A",
  name: id,
  isDefault: false,
  archived: false,
  version: 0,
  last: null,
  unread: 0,
  ownReadAt: "2026-12-01T00:00:00+00:00",
  otherReadAt: null,
  ...extra,
});
const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0]);

describe("detectFileType", () => {
  it("goes by content, not by name", () => {
    expect(detectFileType(bytes(0xff, 0xd8, 0xff, 0xe0), "x.html")).toBe("image/jpeg");
    expect(detectFileType(new TextEncoder().encode("<html><script>"), "foto.jpg")).toBeNull();
    expect(detectFileType(new TextEncoder().encode("<svg onload=x>"), "logo.svg")).toBeNull();
    expect(detectFileType(new TextEncoder().encode("%PDF-1.7"), "a.pdf")).toBe("application/pdf");
    expect(detectFileType(new Uint8Array(), "leer.png")).toBeNull();
  });
  it("takes archives only as Word or Excel files", () => {
    const zip = bytes(0x50, 0x4b, 0x03, 0x04);
    expect(detectFileType(zip, "Angebot.DOCX")).toContain("wordprocessingml");
    expect(detectFileType(zip, "Liste.xlsx")).toContain("spreadsheetml");
    expect(detectFileType(zip, "tool.zip")).toBeNull();
  });
});

describe("cleanFileName", () => {
  it("removes paths and control characters and keeps the ending", () => {
    expect(cleanFileName("C:\\Fotos\\Keller 1.jpg")).toBe("Keller 1.jpg");
    expect(cleanFileName("../../etc/a\u0000b\u202e.pdf")).toBe("ab.pdf");
    expect(cleanFileName(" ")).toBe("Datei");
    const long = cleanFileName(`${"x".repeat(300)}.pdf`);
    expect(long).toHaveLength(200);
    expect(long.endsWith(".pdf")).toBe(true);
  });
});

describe("linkParts", () => {
  const links = (text: string) => linkParts(text).flatMap((p) => p.href ?? []);
  it("finds addresses and leaves punctuation to the sentence", () => {
    expect(linkParts("Siehe https://adovation.de/a?b=1. Danke")).toEqual([
      { text: "Siehe ", href: null },
      { text: "https://adovation.de/a?b=1", href: "https://adovation.de/a?b=1" },
      { text: ". Danke", href: null },
    ]);
    expect(links("(www.adovation.de)")).toEqual(["https://www.adovation.de"]);
  });
  it("never links anything but web addresses", () => {
    expect(links("javascript:alert(1) data:text/html,x ftp://a.de")).toEqual([]);
  });
  it("keeps the whole text", () => {
    const text = "a www.x.de) b https://y.de/(z) c";
    expect(
      linkParts(text)
        .map((p) => p.text)
        .join(""),
    ).toBe(text);
  });
});

describe("layoutMessages", () => {
  it("groups messages and marks days and the first new one", () => {
    const rows = layoutMessages(
      [
        message("1", "2026-12-25T22:58:00+00:00"),
        message("2", "2026-12-25T22:59:00+00:00"),
        message("3", "2026-12-25T23:01:00+00:00"), // midnight in Berlin has passed
        message("4", "2026-12-25T23:02:00+00:00", { own: true }),
        message("5", "2026-12-25T23:03:00.5+00:00"),
        message("6", "2026-12-25T23:03:01+00:00"),
        message("7", "2026-12-25T23:20:00+00:00"),
      ],
      "2026-12-25T23:01:30+00:00",
    );
    expect(rows.filter((r) => r.newDay).map((r) => r.message.id)).toEqual(["1", "3"]);
    expect(rows.filter((r) => r.firstNew).map((r) => r.message.id)).toEqual(["5"]);
    expect(rows.filter((r) => r.continued).map((r) => r.message.id)).toEqual(["2", "4", "6"]);
  });
});

describe("mergeMessages", () => {
  it("keeps older pages and takes changes and deletions from the newest one", () => {
    const old = [message("1", "2026-01-01T00:00:00+00:00"), message("2", "2026-01-02T00:00:00+00:00")];
    const latest = [
      message("2", "2026-01-02T00:00:00+00:00", { body: "neu" }),
      message("3", "2026-01-03T00:00:00+00:00"),
    ];
    expect(mergeMessages(old, latest).map((m) => m.body)).toEqual(["1", "neu", "3"]);
    expect(mergeMessages(old, [])).toEqual([]);
  });
});

describe("channels", () => {
  it("shows the main channel first and archived ones last", () => {
    const sorted = sortChannels([
      channel("Alt", { archived: true }),
      channel("Website"),
      channel("Allgemein", { isDefault: true }),
      channel("Anzeigen"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["Allgemein", "Anzeigen", "Website", "Alt"]);
  });
  it("sums up a client and puts the latest conversation first", () => {
    const at = (time: string) => ({ at: time, author: "x", text: "y" });
    const clients = groupByClient([
      channel("a1", { unread: 1, last: at("2026-12-01T00:00:00+00:00") }),
      channel("c1", { clientId: "c", clientName: "Firma C" }),
      channel("b1", { clientId: "b", clientName: "Firma B", last: at("2026-12-02T00:00:00+00:00") }),
      channel("a2", { unread: 2, last: at("2026-12-03T00:00:00+00:00") }),
    ]);
    expect(clients.map((c) => [c.id, c.unread])).toEqual([
      ["a", 3],
      ["b", 0],
      ["c", 0],
    ]);
  });
});

describe("texts", () => {
  it("shortens previews and names files", () => {
    expect(previewText({ body: "Hallo\n  Welt", fileName: null })).toBe("Hallo Welt");
    expect(previewText({ body: "", fileName: "Plan.pdf" })).toBe("Datei: Plan.pdf");
    expect(previewText({ body: "x".repeat(50), fileName: null }, 10)).toBe(`${"x".repeat(9)}…`);
  });
  it("names days in German time", () => {
    const now = new Date("2026-12-26T12:00:00Z");
    expect(formatDay("2026-12-25T23:30:00Z", now)).toBe("Heute");
    expect(formatDay("2026-12-25T12:00:00Z", now)).toBe("Gestern");
    expect(formatDay("2026-12-21T12:00:00Z", now)).toBe("Montag, 21. Dezember");
    expect(formatDay("2025-12-21T12:00:00Z", now)).toBe("21. Dezember 2025");
  });
});
