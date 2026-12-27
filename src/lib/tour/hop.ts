import type { IconName } from "@/components/icons";
import { activeHref, type NavItem } from "@/lib/nav";
import { EXAMPLE_LEAD_PATH, mark, navLink } from "./steps";

interface Place {
  label: string;
  icon: IconName;
}

/** Stop at the menu between two steps on different pages: shows where the way there is. */
export interface Hop {
  title: string;
  text: string;
  /** CSS selector of what is tapped to get there. */
  target: string;
  from: Place | null;
  to: Place;
}

const BOARD = "/leads/board";

/**
 * How to get from one page to another, or null if nothing has to be opened for it.
 * Phones have a tab bar with a few entries, the others are behind "Mehr".
 */
export function planHop({
  from,
  to,
  nav,
  tabBar,
  back = false,
}: {
  from: string;
  to: string;
  nav: readonly NavItem[];
  tabBar: boolean;
  back?: boolean;
}): Hop | null {
  const entry = (path: string) => nav.find((i) => i.href === activeHref(path, nav)) ?? null;
  const start = entry(from);
  const goal = entry(to);
  if (!goal) return null;

  if (to === EXAMPLE_LEAD_PATH && from === goal.href) {
    return {
      title: "Einen Lead öffnen",
      text: "Tippen Sie in der Liste auf eine Zeile, dann öffnet sich der Lead.",
      target: `${mark("lead-list")} li`,
      from: goal,
      to: { label: "Ein Lead", icon: "user" },
    };
  }
  if (goal === start) return null;

  const title = `${back ? "Zurück" : "Weiter"} zu „${goal.label}“`;
  if (!tabBar) {
    const text = `Links im Menü öffnen Sie den Bereich „${goal.label}“.`;
    return { title, text, target: navLink(goal.href), from: start, to: goal };
  }
  if (goal.href === BOARD) {
    const leads = nav.find((i) => i.href === "/leads") ?? null;
    const text = "Tippen Sie unten auf „Leads“ und dann oben auf „Board“.";
    return { title, text, target: navLink("/leads"), from: leads, to: goal };
  }
  if (goal.secondary) {
    const text = `Tippen Sie unten auf „Mehr“ und dann auf „${goal.label}“.`;
    return { title, text, target: mark("account"), from: { label: "Mehr", icon: "more" }, to: goal };
  }
  const text = `Unten im Menü öffnen Sie den Bereich „${goal.label}“.`;
  return { title, text, target: navLink(goal.href), from: start, to: goal };
}
