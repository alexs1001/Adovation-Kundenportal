import type { LeadEventType, LeadStatus, Tables } from "@/lib/database.types";
import { addDays, berlinToday, midnight } from "@/lib/tracking/range";
import { CHANNEL_GROUP, demoId } from "./mode";

/**
 * Made-up data of the demo: one client with a year of leads, campaigns, a website and
 * messages. Everything is placed relative to `now` and otherwise always the same, so the
 * demo looks equally alive on every day. Pure, no I/O.
 *
 * Phone numbers come from the ranges the Bundesnetzagentur keeps free for films and
 * examples, addresses use the reserved domains example.com and .example.
 */

export const DEMO_CLIENT_ID = demoId(1, 1);
export const DEMO_USER_ID = demoId(2, 1);
export const DEMO_EMAIL = "demo@example.com";
const COLLEAGUE_ID = demoId(2, 2);

const KELLER = { campaign: demoId(3, 1), site: demoId(4, 1) };
const SCHIMMEL = { campaign: demoId(3, 2), site: demoId(4, 2) };
const BALKON = { campaign: demoId(3, 3), site: demoId(4, 3) };
const WEBSITE = { site: demoId(4, 4) };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Days with leads, and a few more with visits for comparisons with the time before. */
const LEAD_DAYS = 365;
/** Another number gives another, equally valid year. This one shows every campaign at its best. */
const SEED = 189;
const VISIT_DAYS = 400;
/** First and last day of the ended campaign, in days before now. */
const BALKON_DAYS = { from: 125, to: 16 };
const SCHIMMEL_SINCE = 240;

export interface DemoVisit {
  siteId: string;
  /** Berlin day, YYYY-MM-DD. */
  day: string;
  at: number;
  source: string | null;
  device: "mobile" | "desktop";
  variant: string | null;
  /** Pages or steps of the form in the order they were seen. */
  steps: { name: string; at: number }[];
  /** When the form was sent, if it was. */
  submittedAt: number | null;
}

export interface DemoData {
  now: number;
  tables: {
    clients: Tables<"clients">[];
    profiles: Tables<"profiles">[];
    campaigns: Tables<"campaigns">[];
    tracking_sites: Tables<"tracking_sites">[];
    leads: Tables<"leads">[];
    lead_events: Tables<"lead_events">[];
    messages: Tables<"messages">[];
    message_reads: Tables<"message_reads">[];
    chat_channels: Tables<"chat_channels">[];
    chat_messages: Tables<"chat_messages">[];
    chat_reactions: Tables<"chat_reactions">[];
    chat_reads: Tables<"chat_reads">[];
    /** Always empty: push needs a real device, the demo only explains it. */
    push_subscriptions: Tables<"push_subscriptions">[];
    /** Only tells which sites have ever counted a visit; the visits are below. */
    page_events: { id: number; site_id: string }[];
  };
  visits: DemoVisit[];
}

/** Always the same numbers for the same seed (mulberry32). */
function random(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    between: (min: number, max: number) => min + next() * (max - min),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!,
    /** Weighted choice. */
    weighted: <T>(list: readonly (readonly [T, number])[]): T => {
      let r = next() * list.reduce((sum, [, w]) => sum + w, 0);
      for (const [value, w] of list) if ((r -= w) < 0) return value;
      return list[0]![0];
    },
  };
}
type Random = ReturnType<typeof random>;

const FIRST_NAMES =
  "Michael Sabine Andreas Petra Stefan Claudia Markus Birgit Frank Monika Jürgen Anja Uwe Katrin Holger Martina Bernd Silke Ralf Nicole Dirk Heike Jens Ute Matthias Tanja Rainer Gabriele Olaf Melanie".split(
    " ",
  );
const LAST_NAMES =
  "Hartmann Seidel Lorenz Brandt Vogt Kühn Pohl Winter Albrecht Ludwig Busch Ziegler Böhm Kraus Franke Sommer Heinrich Schreiber Engel Arnold Thiel Horn Bergmann Pfeiffer Jäger Voigt Sauer Otto Reuter Beck Kern Ernst Ebert Hahn Lindner Graf Noack".split(
    " ",
  );
const POSTAL_CODES =
  "60385 60431 60529 63065 63128 63225 63263 63303 63450 63505 64283 64293 64546 65185 65428 65719 65929 61118 61250 61348 61440".split(
    " ",
  );

interface Topic {
  landingPage: string;
  utmCampaign: string | null;
  terms: readonly string[];
  problems: readonly string[];
  value: readonly [number, number];
}

const TOPICS = new Map<string, Topic>([
  [
    KELLER.site,
    {
      landingPage: "https://keller.musterbau-abdichtung.example/",
      utmCampaign: "Kellerabdichtung Rhein-Main",
      terms: [
        "kellerabdichtung kosten",
        "keller abdichten von innen",
        "nasser keller was tun",
        "keller abdichten firma",
      ],
      problems: [
        "Feuchter Keller",
        "Wasser im Keller nach Starkregen",
        "Nasse Kellerwände",
        "Risse in der Bodenplatte",
      ],
      value: [4800, 18500],
    },
  ],
  [
    SCHIMMEL.site,
    {
      landingPage: "https://schimmel.musterbau-abdichtung.example/",
      utmCampaign: "Schimmel und feuchte Wände",
      terms: [
        "schimmel keller entfernen",
        "feuchte wand sanieren",
        "aufsteigende feuchtigkeit",
        "schimmel sanierung",
      ],
      problems: [
        "Schimmel an der Kellerwand",
        "Aufsteigende Feuchtigkeit",
        "Feuchte Außenwand",
        "Modriger Geruch",
      ],
      value: [1900, 7800],
    },
  ],
  [
    BALKON.site,
    {
      landingPage: "https://balkon.musterbau-abdichtung.example/",
      utmCampaign: "Balkon und Terrasse Herbst",
      terms: ["balkon abdichten", "terrasse undicht", "balkonsanierung kosten"],
      problems: ["Undichter Balkon", "Lose Fliesen auf der Terrasse", "Feuchtigkeit unter dem Balkon"],
      value: [2600, 8900],
    },
  ],
  [
    WEBSITE.site,
    {
      landingPage: "https://www.musterbau-abdichtung.example/kontakt",
      utmCampaign: null,
      terms: [],
      problems: ["Feuchter Keller", "Undichte Terrasse", "Beratung zur Außenabdichtung", "Nasse Wände"],
      value: [2200, 12500],
    },
  ],
]);

const CONTACT_NOTES = [
  "Telefonisch erreicht, schickt noch Fotos per E-Mail.",
  "Sehr interessiert. Möchte erst mit der Hausverwaltung sprechen.",
  "Rückruf am Donnerstag ab 17 Uhr vereinbart.",
  "Mailbox besprochen, E-Mail geschickt.",
  "Ist Eigentümer, Baujahr 1968. Keller bisher ohne Abdichtung.",
];
const APPOINTMENT_NOTES = [
  "Besichtigung vereinbart, Zugang über den Hof.",
  "Termin vor Ort steht. Feuchtemessgerät mitnehmen.",
  "Angebot nach der Besichtigung zugesagt.",
];
const FOLLOW_UP_NOTES = [
  "Angebot verschickt, Entscheidung bis Ende der Woche.",
  "Noch einmal nachgefragt, wartet auf ein zweites Angebot.",
  "Hat zugesagt, sich nach dem Urlaub zu melden.",
];
const LOST_NOTES = [
  "Hat sich für einen anderen Anbieter entschieden.",
  "Projekt auf nächstes Jahr verschoben.",
];

/** Free numbers of the Bundesnetzagentur, see above. */
function phoneNumber(n: number): string {
  const two = String(n % 100).padStart(2, "0");
  const three = String((n * 37) % 1000).padStart(3, "0");
  return [`0171 39200${two}`, `069 90009${three}`, `0176 040690${two}`][n % 3]!;
}

const ascii = (s: string) =>
  s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");

/** Planned next step, `days` from today. */
interface FollowUp {
  days: number;
  note: string;
}

/** The newest leads are chosen by hand: they are what a visitor sees first. */
const RECENT: {
  ago: number;
  site: string;
  status: LeadStatus;
  note?: string;
  value?: number;
  followUp?: FollowUp;
}[] = [
  { ago: 24 * MINUTE, site: KELLER.site, status: "new" },
  { ago: 3 * HOUR, site: WEBSITE.site, status: "new" },
  { ago: 27 * HOUR, site: SCHIMMEL.site, status: "new" },
  {
    ago: 31 * HOUR,
    site: KELLER.site,
    status: "contacted",
    note: "Rückruf morgen ab 17 Uhr vereinbart.",
    followUp: { days: 0, note: "Rückruf ab 17 Uhr" },
  },
  {
    ago: 47 * HOUR,
    site: KELLER.site,
    status: "appointment",
    note: APPOINTMENT_NOTES[0],
    followUp: { days: 2, note: "Besichtigung vor Ort" },
  },
  {
    ago: 54 * HOUR,
    site: SCHIMMEL.site,
    status: "contacted",
    note: CONTACT_NOTES[0],
    followUp: { days: -1, note: "Fotos ansehen und Angebot schicken" },
  },
  { ago: 71 * HOUR, site: KELLER.site, status: "appointment", note: APPOINTMENT_NOTES[1] },
  {
    ago: 78 * HOUR,
    site: WEBSITE.site,
    status: "won",
    note: "Auftrag direkt am Telefon bestätigt.",
    value: 2450,
  },
];
/** Days covered by the leads above. */
const RECENT_DAYS = 4;

function statusFor(daysAgo: number, rnd: Random): LeadStatus {
  if (daysAgo < 10)
    return rnd.weighted([
      ["contacted", 30],
      ["appointment", 38],
      ["won", 14],
      ["lost", 13],
      ["invalid", 5],
    ] as const);
  if (daysAgo < 30)
    return rnd.weighted([
      ["contacted", 9],
      ["appointment", 18],
      ["won", 35],
      ["lost", 34],
      ["invalid", 4],
    ] as const);
  return rnd.weighted([
    ["won", 34],
    ["lost", 61],
    ["invalid", 5],
  ] as const);
}

function siteFor(daysAgo: number, rnd: Random): string {
  return rnd.weighted([
    [KELLER.site, 50],
    [SCHIMMEL.site, daysAgo < SCHIMMEL_SINCE ? 26 : 0],
    [BALKON.site, daysAgo <= BALKON_DAYS.from && daysAgo >= BALKON_DAYS.to ? 24 : 0],
    [WEBSITE.site, 22],
  ]);
}

function buildLeads(now: number, today: string) {
  const leads: Tables<"leads">[] = [];
  const events: Tables<"lead_events">[] = [];
  const iso = (at: number) => new Date(at).toISOString();

  const add = (input: {
    createdAt: number;
    site: string;
    status: LeadStatus;
    rnd: Random;
    note?: string;
    value?: number | null;
    followUp?: FollowUp;
  }) => {
    const { createdAt, site, status, rnd } = input;
    const n = leads.length;
    const id = demoId(5, n + 1);
    const topic = TOPICS.get(site)!;
    const age = now - createdAt;
    const spam = status === "invalid";
    const firstName = FIRST_NAMES[(n * 7) % FIRST_NAMES.length]!;
    const lastName = LAST_NAMES[(n * 11) % LAST_NAMES.length]!;
    const owner = rnd.next() < 0.82;

    const log = (at: number, type: LeadEventType, rest: Partial<Tables<"lead_events">> = {}) =>
      events.push({
        id: demoId(6, events.length + 1),
        lead_id: id,
        type,
        from_status: null,
        to_status: null,
        note: null,
        actor: null,
        // Never in the future, however young the lead is.
        created_at: iso(Math.min(at, now - MINUTE)),
        ...rest,
      });
    const person = () => (rnd.next() < 0.7 ? DEMO_USER_ID : COLLEAGUE_ID);
    const change = (at: number, from: LeadStatus, to: LeadStatus, note?: string) => {
      const actor = person();
      log(at, "status_change", { from_status: from, to_status: to, actor });
      if (note) log(at + MINUTE, "note", { note, actor });
    };

    if (!spam) log(createdAt + 20_000, "email_sent", { note: "Benachrichtigung an Kunde gesendet" });

    // Answers got quicker over time.
    const quick = age < 30 * DAY ? rnd.between(6, 75) : rnd.between(25, 260);
    const contactedAt = createdAt + quick * MINUTE;
    // The later steps share the time since then.
    const span = Math.min(age - quick * MINUTE, 16 * DAY);
    const meetingAt = contactedAt + span * rnd.between(0.15, 0.35);
    const closesAt = contactedAt + span * rnd.between(0.5, 0.95);
    let closedAt: number | null = null;

    if (status === "new") {
      if (age > DAY) log(createdAt + DAY, "reminder_sent", { note: "Erinnerung nach 24 Stunden gesendet" });
    } else if (spam) {
      change(contactedAt, "new", "invalid");
    } else {
      change(
        contactedAt,
        "new",
        "contacted",
        status === "contacted" ? (input.note ?? rnd.pick(CONTACT_NOTES)) : undefined,
      );
      const met = status === "appointment" || status === "won" || rnd.next() < 0.35;
      if (met && status !== "contacted")
        change(
          meetingAt,
          "contacted",
          "appointment",
          status === "appointment" ? input.note : rnd.pick(APPOINTMENT_NOTES),
        );
      if (status === "won" || status === "lost") {
        closedAt = closesAt;
        change(
          closesAt,
          met ? "appointment" : "contacted",
          status,
          status === "lost" ? rnd.pick(LOST_NOTES) : input.note,
        );
      } else if (age > 7 * DAY && rnd.next() < 0.8) {
        // Most open leads are being worked on, a few have gone quiet.
        log(now - rnd.between(1, 5) * DAY, "note", { note: rnd.pick(FOLLOW_UP_NOTES), actor: person() });
      }
    }

    const followUpOn = input.followUp ? addDays(today, input.followUp.days) : null;
    if (followUpOn)
      log((status === "appointment" ? meetingAt : contactedAt) + 2 * MINUTE, "follow_up", {
        note: `Wiedervorlage am ${followUpOn.split("-").reverse().join(".")}: ${input.followUp!.note}`,
        actor: DEMO_USER_ID,
      });

    const value =
      status !== "won"
        ? null
        : input.value !== undefined
          ? input.value
          : Math.round(rnd.between(...topic.value) / 50) * 50;
    const paid = topic.utmCampaign !== null;
    leads.push({
      id,
      client_id: DEMO_CLIENT_ID,
      created_at: iso(createdAt),
      name: spam ? "Backlink Angebot" : `${firstName} ${lastName}`,
      phone: spam ? null : phoneNumber(n),
      email: spam
        ? "werbung@example.com"
        : rnd.next() < 0.8
          ? `${ascii(firstName)}.${ascii(lastName)}@example.com`
          : null,
      postal_code: spam ? null : POSTAL_CODES[(n * 5) % POSTAL_CODES.length]!,
      fields: spam
        ? { problem: "Mehr Besucher für Ihre Website" }
        : {
            gebaeudetyp: rnd.weighted([
              ["Einfamilienhaus", 6],
              ["Reihenhaus", 2],
              ["Mehrfamilienhaus", 2],
            ]),
            eigentum: owner ? "Eigentümer" : "Mieter",
            problem: rnd.pick(topic.problems),
            auftreten: rnd.pick([
              "Seit einigen Wochen",
              "Seit einigen Monaten",
              "Nach Starkregen",
              "Schon länger",
            ]),
            kostenuebernahme: owner ? rnd.pick(["Selbst", "Selbst", "Versicherung"]) : "Vermieter",
          },
      status,
      deal_value: value,
      closed_at: closedAt === null ? null : iso(Math.min(closedAt, now - MINUTE)),
      landing_page: topic.landingPage,
      campaign: null,
      utm_source: paid ? "google" : null,
      utm_medium: paid ? "cpc" : null,
      utm_campaign: topic.utmCampaign,
      utm_term: paid ? rnd.pick(topic.terms) : null,
      utm_content: null,
      gclid: null,
      external_id: null,
      is_test: false,
      follow_up_on: followUpOn,
      follow_up_note: input.followUp?.note ?? null,
      site_id: site,
    });
  };

  RECENT.forEach((r, i) => add({ ...r, createdAt: now - r.ago, rnd: random(100 + i) }));

  // Slowly more leads per day, so every comparison with the time before shows growth.
  let due = 0;
  let missingValue = false;
  for (let daysAgo = RECENT_DAYS; daysAgo < LEAD_DAYS; daysAgo++) {
    due += 1.25 - 0.75 * (daysAgo / LEAD_DAYS);
    const day = midnight(addDays(today, -daysAgo));
    // Some days bring none, others several, the sum stays the same.
    const arrivals = Math.max(
      0,
      Math.round(due + random(SEED * 1_000_003 + 500_000 + daysAgo).between(-1.3, 1.3)),
    );
    due -= arrivals;
    for (let i = 0; i < arrivals; i++) {
      const rnd = random(SEED * 1_000_003 + daysAgo * 31 + i);
      const status = statusFor(daysAgo, rnd);
      // One order still waits for its value, for "Handlungsbedarf".
      const open = status === "won" && !missingValue && daysAgo >= 8;
      if (open) missingValue = true;
      add({
        createdAt: Date.parse(day) + rnd.between(7, 20.5) * HOUR,
        site: siteFor(daysAgo, rnd),
        status,
        rnd,
        value: open ? null : undefined,
      });
    }
  }
  return { leads, events };
}

const FORM_STEPS = ["Landingpage", "Anfrage: Gebäude", "Anfrage: Problem", "Anfrage: Kontaktdaten"];
const WEBSITE_PAGES = [
  ["/leistungen/kellerabdichtung", 30],
  ["/leistungen", 26],
  ["/referenzen", 20],
  ["/ueber-uns", 13],
  ["/kontakt", 11],
] as const;

function buildVisits(now: number, today: string, leads: readonly Tables<"leads">[]): DemoVisit[] {
  const visits: DemoVisit[] = [];
  const dayOf = (at: number) => berlinToday(new Date(at));

  const add = (siteId: string, at: number, day: string, rnd: Random, submitted: boolean) => {
    const website = siteId === WEBSITE.site;
    const names: string[] = [];
    if (website) {
      names.push(rnd.next() < 0.72 ? "/" : "/leistungen/kellerabdichtung");
      while (names.length < 7 && rnd.next() < 0.52) names.push(rnd.weighted(WEBSITE_PAGES));
      if (submitted) names.push("/kontakt");
    } else if (submitted) names.push(...FORM_STEPS);
    else {
      names.push(FORM_STEPS[0]!);
      for (const [i, chance] of [0.38, 0.72, 0.55].entries()) {
        if (rnd.next() >= chance) break;
        names.push(FORM_STEPS[i + 1]!);
      }
    }
    // A sent form belongs to a lead, whose arrival is the end of the visit.
    const gaps = names.map(() => rnd.between(9, 58) * 1000);
    let t = submitted ? at - gaps.reduce((a, b) => a + b, 0) : at;
    const steps = names.map((name, i) => {
      const step = { name, at: t };
      t += gaps[i]!;
      return step;
    });
    if (!submitted && t > now) return;
    visits.push({
      siteId,
      day,
      at: steps[0]!.at,
      source: website
        ? rnd.weighted([
            ["google.com", 55],
            [null, 28],
            ["facebook.com", 9],
            ["bing.com", 8],
          ])
        : rnd.weighted([
            ["google", 86],
            ["bing", 9],
            [null, 5],
          ]),
      device: rnd.next() < (website ? 0.61 : 0.74) ? "mobile" : "desktop",
      variant: website ? null : rnd.pick(["Anzeige A", "Anzeige B"]),
      steps,
      submittedAt: submitted ? at : null,
    });
  };

  leads.forEach((l, i) => {
    if (l.status === "invalid") return;
    const at = Date.parse(l.created_at);
    add(l.site_id!, at, dayOf(at), random(50_000 + i), true);
  });

  const perDay: [string, number, (daysAgo: number) => boolean][] = [
    [KELLER.site, 8.5, () => true],
    [SCHIMMEL.site, 5, (d) => d < SCHIMMEL_SINCE],
    [BALKON.site, 6, (d) => d <= BALKON_DAYS.from && d >= BALKON_DAYS.to],
    [WEBSITE.site, 14, () => true],
  ];
  for (let daysAgo = 0; daysAgo < VISIT_DAYS; daysAgo++) {
    const day = addDays(today, -daysAgo);
    const start = Date.parse(midnight(day));
    const weekend = [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay()) ? 0.75 : 1;
    perDay.forEach(([siteId, rate, runs], s) => {
      if (!runs(daysAgo)) return;
      const rnd = random(daysAgo * 17 + s + 200_000);
      const count = Math.round(rate * weekend * (1 - 0.35 * (daysAgo / VISIT_DAYS)) * rnd.between(0.7, 1.3));
      for (let i = 0; i < count; i++) add(siteId, start + rnd.between(6.5, 23) * HOUR, day, rnd, false);
    });
  }
  return visits;
}

/**
 * The chat with the team: two channels, the newest message in "Allgemein" is unread.
 * Without files, because those lie in the storage and not in the database.
 */
function buildChat(now: number) {
  const TEAM_ID = demoId(2, 3);
  const general = demoId(CHANNEL_GROUP, 1);
  const cellar = demoId(CHANNEL_GROUP, 2);
  const at = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString();
  const AUTHORS = {
    team: { author_id: TEAM_ID, author_name: "Adovation-Team", author_side: "team" as const },
    thomas: { author_id: DEMO_USER_ID, author_name: "Thomas Muster", author_side: "client" as const },
    julia: { author_id: COLLEAGUE_ID, author_name: "Julia Muster", author_side: "client" as const },
  };
  const lines: [channel: string, hoursAgo: number, author: keyof typeof AUTHORS, body: string][] = [
    [
      general,
      75,
      "team",
      "Guten Tag! Hier erreichen Sie uns direkt, ganz ohne E-Mail. Schreiben Sie einfach los.",
    ],
    [general, 74.6, "thomas", "Sehr gut. Wir sind nächste Woche Montag und Dienstag auf einer Messe."],
    [
      general,
      74.4,
      "team",
      "Danke für den Hinweis. Wir lassen die Anzeigen an den beiden Tagen ruhiger laufen.",
    ],
    [general, 27, "julia", "Könnt ihr auf der Website unsere neue Telefonnummer eintragen?"],
    [general, 25.5, "team", "Ist erledigt, die neue Nummer steht oben und im Kontaktbereich."],
    [general, 25.2, "thomas", "Perfekt, danke!"],
    [
      general,
      1.5,
      "team",
      "Kurze Frage: Übernehmen Sie auch Aufträge im Raum Darmstadt? Dort wird gerade viel gesucht.",
    ],
    [cellar, 122, "team", "In diesem Kanal geht es nur um Ihre Kampagne zur Kellerabdichtung."],
    [cellar, 121, "thomas", "Die Anfragen aus Offenbach passen sehr gut, davon gerne mehr."],
    [cellar, 119.5, "team", "Machen wir. Wir zeigen die Anzeigen dort ab morgen häufiger."],
  ];
  const messages: Tables<"chat_messages">[] = lines.map(([channel, hoursAgo, author, body], i) => ({
    id: demoId(9, i + 1),
    channel_id: channel,
    client_id: DEMO_CLIENT_ID,
    ...AUTHORS[author],
    body,
    reply_to: null,
    file_key: null,
    file_name: null,
    file_type: null,
    file_size: null,
    created_at: at(hoursAgo),
    edited_at: null,
    deleted_at: null,
  }));
  const channel = (id: string, name: string, isDefault: boolean) => ({
    id,
    client_id: DEMO_CLIENT_ID,
    name,
    is_default: isDefault,
    created_at: at(LEAD_DAYS * 24),
    archived_at: null,
    version: 1,
  });
  const read = (channelId: string, userId: string, side: "team" | "client", hoursAgo: number) => ({
    channel_id: channelId,
    user_id: userId,
    side,
    last_read_at: at(hoursAgo),
    notified_at: null,
  });
  return {
    chat_channels: [channel(general, "Allgemein", true), channel(cellar, "Kellerabdichtung", false)],
    chat_messages: messages,
    chat_reactions: [
      { message_id: demoId(9, 5), user_id: COLLEAGUE_ID, emoji: "👍", created_at: at(25.4) },
      { message_id: demoId(9, 9), user_id: TEAM_ID, emoji: "👍", created_at: at(120) },
    ],
    chat_reads: [
      read(general, DEMO_USER_ID, "client", 25),
      read(general, TEAM_ID, "team", 1.5),
      read(cellar, DEMO_USER_ID, "client", 100),
      read(cellar, TEAM_ID, "team", 100),
    ],
  };
}

export function buildDemoData(now: number): DemoData {
  const today = berlinToday(new Date(now));
  const ago = (days: number) => new Date(now - days * DAY).toISOString();
  const { leads, events } = buildLeads(now, today);

  const site = (
    id: string,
    n: number,
    label: string,
    host: string,
    campaign: string | null,
    created: string,
  ): Tables<"tracking_sites"> => ({
    id,
    client_id: DEMO_CLIENT_ID,
    site_id: `demo-${n}`,
    label,
    domains: [`${host}.musterbau-abdichtung.example`],
    kind: campaign ? "landing_page" : "website",
    campaign_id: campaign,
    path: "/",
    created_at: created,
  });
  const campaign = (id: string, name: string, created: string, ended: string | null) => ({
    id,
    client_id: DEMO_CLIENT_ID,
    name,
    created_at: created,
    ended_at: ended,
  });
  const profile = (id: string, name: string) => ({
    id,
    role: "client" as const,
    client_id: DEMO_CLIENT_ID,
    full_name: name,
    created_at: ago(LEAD_DAYS + 1),
  });
  const message = (n: number, days: number, title: string, body: string) => ({
    id: demoId(7, n),
    title,
    body,
    link_label: null,
    link_url: null,
    created_by: null,
    created_at: ago(days),
    withdrawn_at: null,
  });
  const field = (key: string, label: string) => ({ key, label, type: "text", required: false });

  const messages = [
    message(
      1,
      0.2,
      "So erreichen wir Sie im Portal",
      "Guten Tag,\n\nwenn es etwas Wichtiges gibt, zum Beispiel eine neue Landingpage oder ein Update im Portal, schreiben wir Ihnen hier. Die Nachricht öffnet sich beim nächsten Besuch von selbst, und unter „Ankündigungen“ können Sie alles noch einmal nachlesen.\n\nSchauen Sie sich in Ruhe um. Alle Daten in dieser Demo sind erfunden.\n\nIhr Adovation-Team",
    ),
    message(
      2,
      33,
      "Neu: Leads als Board",
      "Unter „Board“ sehen Sie Ihre Leads jetzt als Karten. Ziehen Sie eine Karte einfach weiter, sobald sich etwas tut: von „Neu“ über „Kontaktiert“ und „Termin“ bis „Auftrag“.",
    ),
    message(
      3,
      SCHIMMEL_SINCE,
      "Ihre zweite Kampagne läuft",
      "Die Kampagne „Schimmel und feuchte Wände“ ist gestartet. Besucher und Anfragen sehen Sie ab sofort unter „Kampagnen“, getrennt von Ihrer Kellerabdichtung.",
    ),
  ];

  const sites = [
    site(KELLER.site, 1, "Landingpage Kellerabdichtung", "keller", KELLER.campaign, ago(VISIT_DAYS)),
    site(SCHIMMEL.site, 2, "Landingpage Schimmel", "schimmel", SCHIMMEL.campaign, ago(SCHIMMEL_SINCE)),
    site(BALKON.site, 3, "Landingpage Balkon", "balkon", BALKON.campaign, ago(BALKON_DAYS.from)),
    site(WEBSITE.site, 4, "musterbau-abdichtung.example", "www", null, ago(VISIT_DAYS)),
  ];

  return {
    now,
    tables: {
      clients: [
        {
          id: DEMO_CLIENT_ID,
          name: "Musterbau Abdichtung GmbH",
          slug: "demo",
          notification_emails: [DEMO_EMAIL],
          field_config: [
            field("gebaeudetyp", "Gebäudetyp"),
            field("eigentum", "Eigentumsverhältnis"),
            field("problem", "Problem"),
            field("auftreten", "Auftreten des Problems"),
            field("kostenuebernahme", "Kostenübernahme"),
          ],
          active: true,
          show_reports: true,
          show_performance: false,
          show_campaigns: true,
          show_website: true,
          created_at: ago(LEAD_DAYS + 1),
        },
      ],
      profiles: [profile(DEMO_USER_ID, "Thomas Muster"), profile(COLLEAGUE_ID, "Julia Muster")],
      campaigns: [
        campaign(KELLER.campaign, "Kellerabdichtung Rhein-Main", ago(VISIT_DAYS), null),
        campaign(SCHIMMEL.campaign, "Schimmel und feuchte Wände", ago(SCHIMMEL_SINCE), null),
        campaign(BALKON.campaign, "Balkon und Terrasse Herbst", ago(BALKON_DAYS.from), ago(BALKON_DAYS.to)),
      ],
      tracking_sites: sites,
      leads,
      lead_events: events,
      messages,
      // The newest one opens by itself after the tour.
      message_reads: messages
        .slice(1)
        .map((m) => ({ message_id: m.id, user_id: DEMO_USER_ID, read_at: m.created_at })),
      ...buildChat(now),
      push_subscriptions: [],
      page_events: sites.map((s, i) => ({ id: i + 1, site_id: s.id })),
    },
    visits: buildVisits(now, today, leads),
  };
}
