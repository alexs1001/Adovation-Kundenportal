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

export function navGroups(access: { admin: boolean; reports: boolean; performance: boolean }): NavGroup[] {
  const analysis: NavItem[] = [];
  if (access.reports) {
    analysis.push({
      href: "/reports",
      label: "Auswertung",
      icon: "reports",
      keywords: "bericht statistik kennzahlen umsatz",
    });
  }
  if (!access.admin && access.performance) {
    analysis.push({
      href: "/performance",
      label: "Page-Performance",
      short: "Seiten",
      icon: "performance",
      keywords: "landingpage besucher conversion funnel",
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
      items: [{ href: "/admin", label: "Kunden", icon: "clients", keywords: "team zugänge verwaltung" }],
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
