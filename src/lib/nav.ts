import type { IconName } from "@/components/icons";

/** Menu of the portal. Pure data, shared by sidebar, tab bar, top bar and command palette. */
export type NavCounter = "leads" | "chat";

export interface NavItem {
  href: string;
  label: string;
  /** Shorter label for the tab bar on phones. */
  short?: string;
  icon: IconName;
  /** Number in magenta: leads nobody has worked on yet, or unread chat messages. */
  counter?: NavCounter;
  /** Phones: only in the "Mehr" sheet, not in the tab bar. */
  secondary?: boolean;
  /** Extra words the command palette finds it by. */
  keywords?: string;
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

/** Start page after login and behind the logo. */
export const homeHref = (admin: boolean) => (admin ? "/admin" : "/dashboard");

export interface NavAccess {
  admin: boolean;
  reports: boolean;
  campaigns: boolean;
  website: boolean;
}

export function navGroups(access: NavAccess): NavGroup[] {
  const analysis: NavItem[] = [];
  // Admins find campaigns and website at the client they belong to.
  if (!access.admin && access.campaigns) {
    analysis.push({
      href: "/campaigns",
      label: "Kampagnen",
      icon: "campaign",
      keywords: "landingpage werbung anzeigen besucher conversion",
    });
  }
  if (!access.admin && access.website) {
    analysis.push({
      href: "/website",
      label: "Website",
      icon: "website",
      // The tab bar holds five entries including "Mehr".
      secondary: analysis.length > 0,
      keywords: "homepage besucher seiten herkunft",
    });
  }
  if (access.reports) {
    analysis.push({
      href: "/reports",
      label: "Auswertung",
      icon: "reports",
      secondary: access.admin || analysis.length > 0,
      keywords: "bericht statistik kennzahlen umsatz",
    });
  }
  const groups: NavGroup[] = [
    {
      label: null,
      items: [
        { href: "/dashboard", label: "Dashboard", icon: "dashboard", keywords: "start übersicht home" },
      ],
    },
    {
      label: "Anfragen",
      items: [
        {
          href: "/heute",
          label: "Heute zu tun",
          icon: "today",
          // The dashboard leads there; the tab bar is full.
          secondary: true,
          keywords: "wiedervorlage anrufen erinnerung fällig aufgaben",
        },
        { href: "/leads", label: "Leads", icon: "leads", counter: "leads", keywords: "liste kontakte" },
        {
          href: "/leads/board",
          label: "Board",
          icon: "board",
          secondary: true,
          keywords: "pipeline karten kanban",
        },
      ],
    },
    { label: "Analyse", items: analysis },
  ];
  const chat: NavItem = {
    href: "/chat",
    label: "Chat",
    icon: "chat",
    counter: "chat",
    keywords: "schreiben nachricht fragen kontakt unterhaltung",
  };
  if (access.admin) {
    groups.push({
      label: "Verwaltung",
      items: [
        chat,
        {
          href: "/admin",
          label: "Kunden",
          icon: "clients",
          keywords: "team zugänge verwaltung kampagnen website",
        },
        {
          href: "/admin/messages",
          label: "Ankündigungen",
          icon: "megaphone",
          secondary: true,
          keywords: "nachricht mitteilung kunden informieren rundschreiben",
        },
      ],
    });
  } else {
    groups.push({
      label: "Adovation",
      items: [
        chat,
        {
          href: "/messages",
          label: "Ankündigungen",
          icon: "megaphone",
          secondary: true,
          keywords: "nachricht mitteilung team",
        },
      ],
    });
  }
  return groups.filter((g) => g.items.length > 0);
}

/** The entry a path belongs to: the longest one that fits, so the board is not also "Leads". */
export function activeHref(pathname: string, items: readonly NavItem[]): string | null {
  return items
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .reduce<string | null>((best, i) => (best === null || i.href.length > best.length ? i.href : best), null);
}
