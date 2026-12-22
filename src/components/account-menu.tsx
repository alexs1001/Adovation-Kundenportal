"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/** Account menu in the phone header; closes on navigation, outside taps and Escape. */
export function AccountMenu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  useEffect(() => {
    const close = (e: Event) => {
      const menu = ref.current;
      if (!menu?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.contains(e.target as Node))
        menu.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label="Konto"
        className="cursor-pointer list-none rounded-lg [&::-webkit-details-marker]:hidden"
      >
        {trigger}
      </summary>
      <div className="bg-panel border-panel-line absolute right-0 mt-2 w-72 rounded-2xl border p-2 pt-4 shadow-2xl">
        {children}
      </div>
    </details>
  );
}
