"use client";

import { useEffect, useSyncExternalStore } from "react";

export interface CrumbTrail {
  parent: { href: string; label: string };
  label: string;
}

let current: CrumbTrail | null = null;
const listeners = new Set<() => void>();

function set(trail: CrumbTrail | null) {
  current = trail;
  listeners.forEach((l) => l());
}

/** Tells the top bar where a detail page belongs. Pages kept hidden by Next withdraw theirs. */
export function Crumb({ parent, label }: CrumbTrail) {
  const { href, label: parentLabel } = parent;
  useEffect(() => {
    const mine: CrumbTrail = { parent: { href, label: parentLabel }, label };
    set(mine);
    return () => {
      if (current === mine) set(null);
    };
  }, [href, parentLabel, label]);
  return null;
}

export const useCrumbTrail = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null,
  );
