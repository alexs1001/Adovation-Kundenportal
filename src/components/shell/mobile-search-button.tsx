"use client";

import type { ReactNode } from "react";
import { openCommandPalette } from "./command-palette";

export function MobileSearchButton({ children }: { children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      aria-label="Suchen"
      data-tour="search"
      className="text-muted active:bg-press -mr-2 flex size-10 items-center justify-center rounded-lg transition-colors lg:hidden"
    >
      {children}
    </button>
  );
}
