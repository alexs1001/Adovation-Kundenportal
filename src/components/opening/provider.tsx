"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { firstOpening, OPENING_PATHS } from "@/lib/opening/session";
import { Opening } from "./opening";

const OpeningContext = createContext(false);

/** Whether the opening is on screen. The tour and messages wait for its end. */
export const useOpening = () => useContext(OpeningContext);

/**
 * Plays the opening once per browser tab, on the start page. Whoever enters the tab on another
 * page does not get it later; only the password step after a first login does not count.
 */
export function OpeningProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [phase, setPhase] = useState<"waiting" | "playing" | "over">("waiting");
  const end = useCallback(() => setPhase("over"), []);

  if (phase === "waiting") {
    if (OPENING_PATHS.includes(pathname)) setPhase("playing");
    else if (pathname !== "/konto") setPhase("over");
  }

  useEffect(() => {
    if (phase !== "over") return;
    firstOpening(); // counts as opened
    delete document.documentElement.dataset.opening;
  }, [phase]);

  return (
    <OpeningContext value={phase === "playing"}>
      {children}
      {phase === "playing" && <Opening onDone={end} />}
    </OpeningContext>
  );
}
