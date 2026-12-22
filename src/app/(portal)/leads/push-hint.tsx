"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Icon } from "@/components/icons";
import { surface } from "@/components/ui";

const KEY = "push-hint-dismissed";
const CHANGED = "push-hint-changed";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

function dismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Phones only: points to push notifications until they are on or the hint is closed. */
export function PushHint() {
  // Hidden while rendering on the server, so a closed hint never flashes.
  const hidden = useSyncExternalStore(subscribe, dismissed, () => true);
  if (hidden) return null;

  const close = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // Private mode without storage: the hint comes back on the next visit.
    }
    window.dispatchEvent(new Event(CHANGED));
  };

  return (
    <div className={`${surface} flex items-center gap-3 p-4 lg:hidden`}>
      <span className="bg-accent-soft text-accent-text inline-flex size-10 shrink-0 items-center justify-center rounded-lg">
        <Icon name="bell" />
      </span>
      <div className="min-w-0 flex-1">
        <Link href="/handy" className="text-sm font-semibold hover:underline">
          Neue Leads aufs Handy bekommen
        </Link>
        <p className="text-muted text-[13px] leading-5">
          Einmal einrichten, dann meldet sich jeder Lead sofort.
        </p>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Hinweis schließen"
        className="text-muted hover:text-ink -mr-1 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-xl leading-none"
      >
        <span aria-hidden>×</span>
      </button>
    </div>
  );
}
