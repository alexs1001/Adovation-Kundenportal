import { BRAND } from "@/lib/brand";

export interface TourStep {
  id: string;
  title: string;
  text: string;
  /** Page the step happens on. Without it the tour stays where it is. */
  path?: string;
  /** CSS selector of the highlighted part. Without it the step is shown in the middle. */
  target?: string;
}

/** Lead with made-up data, so the tour works before the first real lead has arrived. */
export const EXAMPLE_LEAD_PATH = "/leads/beispiel";

/** Parts of the page that steps point at, see `data-tour`. */
export const mark = (name: string) => `[data-tour="${name}"]`;
export const navLink = (href: string) => `${mark("nav")} a[href="${href}"]`;

/**
 * Steps of the guided tour. `nav` holds the menu entries this user has, so nobody
 * is led to a section that is switched off for them.
 */
export function tourSteps({
  admin,
  nav,
  demo = false,
}: {
  admin: boolean;
  nav: string[];
  /** Visitors of the demo first learn that they cannot break anything. */
  demo?: boolean;
}): TourStep[] {
  const has = (href: string) => nav.includes(href);
  const steps: (TourStep | false)[] = [
    {
      id: "welcome",
      title: `Willkommen bei ${BRAND.name}`,
      text: demo
        ? "So sieht das Portal für Sie als Kunde aus, hier mit erfundenen Daten. Sie können alles anklicken und ausprobieren, gespeichert wird nichts. Wir führen Sie einmal durch alle Bereiche."
        : "Wir zeigen Ihnen in etwa zwei Minuten, wo Sie was finden. Mit „Weiter“ geht es zum nächsten Schritt.",
    },
    {
      id: "nav",
      target: mark("nav"),
      title: "Ihr Menü",
      text: "Hier wechseln Sie zwischen den Bereichen. Eine Zahl in Magenta zeigt, dass dort etwas Neues auf Sie wartet.",
    },
    admin && {
      id: "clients",
      path: "/admin",
      target: mark("client-list"),
      title: "Alle Kunden auf einen Blick",
      text: "Jede Zeile ist ein Kunde mit seinen Leads und Aufträgen. Ein Klick öffnet Kampagnen, Website, Formularfelder und Zugänge.",
    },
    admin && {
      id: "new-client",
      path: "/admin",
      target: mark("new-client"),
      title: "Neuen Kunden anlegen",
      text: "Hier legen Sie einen Kunden an. Danach legen Sie eine Kampagne an, binden die Landingpage an und laden die Mitarbeiter ein.",
    },
    {
      id: "attention",
      path: "/dashboard",
      target: mark("dashboard-attention"),
      title: "Wer wartet auf Sie?",
      text: "Auf dem Dashboard steht unter „Handlungsbedarf“, bei wem Sie sich melden sollten. „Anrufen“ wählt die Nummer, der Haken setzt einen neuen Lead auf „Kontaktiert“.",
    },
    {
      id: "numbers",
      path: "/dashboard",
      target: mark("dashboard-numbers"),
      title: "Ihre Zahlen",
      text: admin
        ? "Leads, Aufträge und Auftragswert. Oben wählen Sie den Zeitraum und den Kunden. Mehr dazu steht weiter unten bei „Alle Zahlen und Verlauf“."
        : "Leads, Aufträge und Auftragswert. Den Zeitraum wählen Sie oben rechts. Mehr dazu steht weiter unten bei „Alle Zahlen und Verlauf“.",
    },
    {
      id: "search",
      target: mark("search"),
      title: "Alles schnell finden",
      text: "Von jeder Seite aus suchen Sie hier nach Name, Telefonnummer oder Postleitzahl oder springen direkt zu einem Bereich.",
    },
    has("/heute") && {
      id: "today",
      path: "/heute",
      target: mark("today"),
      title: "Heute zu tun",
      text: "Hier steht, wen Sie heute anrufen sollten: neue Leads und Leads, die Sie sich für heute vorgemerkt haben. Den Tag tragen Sie beim Lead unter „Wann geht es weiter?“ ein.",
    },
    {
      id: "leads",
      path: "/leads",
      target: mark("lead-list"),
      title: "Ihre Leads",
      text: "Jede Anfrage über die Landingpage erscheint automatisch hier. Neue Leads haben links einen Streifen in Magenta. Über den Hörer rufen Sie direkt an.",
    },
    {
      id: "filters",
      path: "/leads",
      target: mark("lead-filters"),
      title: "Schnell den richtigen Lead finden",
      text: "Filtern Sie nach Stand und Zeitraum oder suchen Sie nach Name, Telefonnummer und Postleitzahl.",
    },
    {
      id: "contact",
      path: EXAMPLE_LEAD_PATH,
      target: mark("lead-contact"),
      title: "Lead öffnen und anrufen",
      text: "So sieht ein geöffneter Lead aus, hier mit erfundenen Daten. Mit einem Tipp rufen Sie an oder schreiben eine E-Mail.",
    },
    {
      id: "status",
      path: EXAMPLE_LEAD_PATH,
      target: mark("lead-status"),
      title: "Stand festhalten",
      text: "Tippen Sie nach dem Anruf an, was passiert ist. Bei „Auftrag“ tragen Sie auch den Auftragswert ein.",
    },
    {
      id: "notes",
      path: EXAMPLE_LEAD_PATH,
      target: mark("lead-notes"),
      title: "Notizen und Verlauf",
      text: "Halten Sie Absprachen fest. Darunter sehen Sie, wer wann was geändert hat.",
    },
    {
      id: "board",
      path: "/leads/board",
      target: mark("view-switch"),
      title: "Liste oder Board",
      text: "Im Board sehen Sie Ihre Leads als Karten und ziehen sie von „Neu“ bis „Auftrag“. Hier wechseln Sie die Ansicht.",
    },
    has("/reports") && {
      id: "reports",
      path: "/reports",
      target: mark("report-summary"),
      title: "Auswertung",
      text: "Hier sehen Sie, wie viele Leads zu Terminen und Aufträgen wurden und was sie wert sind.",
    },
    has("/campaigns") && {
      id: "campaigns",
      path: "/campaigns",
      target: mark("campaigns"),
      title: "Kampagnen",
      text: "Hier sehen Sie zu jeder Werbekampagne, wie viele Besucher kamen und wie viele davon angefragt haben.",
    },
    has("/website") && {
      id: "website",
      path: "/website",
      target: mark("website"),
      title: "Website",
      text: "Getrennt davon stehen hier die Zahlen Ihrer Website: Besucher, beliebte Seiten und Herkunft.",
    },
    has("/chat") && {
      id: "chat",
      target: navLink("/chat"),
      title: "Chat",
      text: admin
        ? "Hier schreiben Sie mit Ihren Kunden. Jeder Kunde hat seinen eigenen Chat und sieht die anderen nicht."
        : "Hier schreiben Sie direkt mit uns, auch mit Fotos und Dateien. Ungelesene Nachrichten sehen Sie an der Zahl.",
    },
    admin
      ? {
          id: "messages",
          path: "/admin/messages",
          target: mark("messages"),
          title: "Ankündigungen",
          text: "Hier informieren Sie alle oder einzelne Kunden auf einmal. Die Ankündigung öffnet sich groß auf dem Dashboard des Kunden, und Sie sehen, wer sie gelesen hat.",
        }
      : {
          id: "messages",
          path: "/messages",
          target: mark("messages"),
          title: "Ankündigungen",
          text: "Wichtige Mitteilungen von uns öffnen sich auf Ihrem Dashboard. Hier können Sie jede in Ruhe nachlesen.",
        },
    {
      id: "account",
      target: mark("account"),
      title: demo ? "Jetzt sind Sie dran" : "Das war’s schon",
      text: demo
        ? "Schauen Sie sich in Ruhe um. Hier starten Sie den Rundgang jederzeit neu, schalten die dunkle Ansicht ein oder beenden die Demo."
        : "Hier finden Sie Ihren Zugang mit Name und Passwort, die dunkle Ansicht und „Abmelden“. Auch diesen Rundgang starten Sie hier jederzeit neu.",
    },
  ];
  return steps.filter((s): s is TourStep => s !== false);
}
