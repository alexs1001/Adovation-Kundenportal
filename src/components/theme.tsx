"use client";

import { THEME_KEY } from "@/lib/theme";
import { Icon } from "./icons";

/** Switches between the light and dark theme and remembers the choice on this device. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const toggle = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private mode without storage: the choice only lasts for this visit.
    }
  };
  return (
    <button type="button" onClick={toggle} className={className}>
      <span className="flex items-center gap-3 dark:hidden">
        <Icon name="moon" /> Dunkle Ansicht
      </span>
      <span className="hidden items-center gap-3 dark:flex">
        <Icon name="sun" /> Helle Ansicht
      </span>
    </button>
  );
}
