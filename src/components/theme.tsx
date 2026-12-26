"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY } from "@/lib/theme";
import { Icon } from "./icons";

const subscribe = (changed: () => void) => {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
};

/** Switches between the light and dark theme and remembers the choice on this device. */
export function toggleTheme() {
  const root = document.documentElement;
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  const apply = () => {
    root.dataset.theme = next;
  };
  // Colors blend as one picture instead of every element fading on its own.
  if (document.startViewTransition) document.startViewTransition(apply);
  else apply();
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Private mode without storage: the choice only lasts for this visit.
  }
}

export const useDarkTheme = () =>
  useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );

export function ThemeSwitch({ className }: { className: string }) {
  const dark = useDarkTheme();
  return (
    <label className={className}>
      <Icon name="moon" className="size-[18px]" />
      <span className="flex-1">Dunkle Ansicht</span>
      <input type="checkbox" role="switch" checked={dark} onChange={toggleTheme} className="switch" />
    </label>
  );
}
