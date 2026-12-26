"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "@/components/icons";
import { SIDEBAR_KEY } from "@/lib/theme";

const subscribe = (changed: () => void) => {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["data-sidebar"] });
  return () => observer.disconnect();
};

export function toggleSidebar() {
  const { dataset } = document.documentElement;
  const rail = dataset.sidebar !== "rail";
  if (rail) dataset.sidebar = "rail";
  else delete dataset.sidebar;
  try {
    localStorage.setItem(SIDEBAR_KEY, rail ? "rail" : "full");
  } catch {
    // Private mode without storage: the choice only lasts for this visit.
  }
}

/** Collapses the sidebar to its icons and remembers that on this device. Also ⌘B / Ctrl+B. */
export function SidebarToggle({ className }: { className: string }) {
  const rail = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.sidebar === "rail",
    () => false,
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const label = rail ? "Menü ausklappen" : "Menü einklappen";
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-expanded={!rail}
      aria-label={label}
      title={label}
      className={className}
    >
      <Icon name="sidebar" className="size-[18px]" />
    </button>
  );
}
