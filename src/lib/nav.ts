import type { IconName } from "@/components/icons";

/** Menu of the portal. Pure data, shared by sidebar, tab bar, top bar and command palette. */
export interface NavItem {
  href: string;
  label: string;
  /** Shorter label for the tab bar on phones. */
  short?: string;
  icon: IconName;
  /** Shows how many leads nobody has worked on yet. */
  counter?: boolean;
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
      keywords: "homepage besucher seiten herkunft",
    });
  }
  if (access.reports) {
    analysis.push({
      href: "/reports",
      label: "Auswertung",
      icon: "reports",
      // The tab bar holds five entries including "Mehr".
      secondary: analysis.length > 1,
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
        { href: "/leads", label: "Leads", icon: "leads", counter: true, keywords: "liste kontakte" },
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
  if (access.admin) {
    groups.push({
      label: "Verwaltung",
      items: [
        {
          href: "/admin",
          label: "Kunden",
          icon: "clients",
          keywords: "team zugänge verwaltung kampagnen website",
        },
        {
          href: "/admin/messages",
          label: "Nachrichten",
          icon: "megaphone",
          secondary: true,
          keywords: "mitteilung kunden informieren",
        },
      ],
    });
  } else {
    groups.push({
      label: "Adovation",
      items: [
        {
          href: "/messages",
          label: "Nachrichten",
          icon: "megaphone",
          secondary: true,
          keywords: "mitteilung team",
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
