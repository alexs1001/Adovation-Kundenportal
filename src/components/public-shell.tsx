import type { ReactNode } from "react";
import { Logo } from "./logo";

/** Frame of all pages without login: dark brand side, content on the right (below on phones). */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-full flex-1 grid-rows-[auto_1fr] lg:grid-cols-[1fr_1fr] lg:grid-rows-1">
      <aside className="bg-panel dark:border-line flex flex-col overflow-hidden px-6 py-5 text-white lg:sticky lg:top-0 lg:h-dvh lg:p-12 dark:border-r">
        <Logo size="lg" className="relative self-start max-lg:hidden" />
        <Logo className="relative self-start lg:hidden" />
        <p className="relative mt-16 hidden max-w-md text-5xl leading-[1.05] font-semibold tracking-[-0.04em] text-balance lg:block xl:text-6xl">
          Vom ersten Klick bis zum Auftrag.
        </p>
        {/* The way from click to order as bars, the same picture as the panel in the portal. */}
        <div aria-hidden className="mt-auto -mr-12 hidden flex-col gap-4 lg:flex">
          {[100, 78, 46, 24].map((width, i) => (
            <div
              key={width}
              className={`animate-grow-x h-[7vh] origin-left ${i === 3 ? "bg-accent" : "bg-white"}`}
              style={{
                width: `${width}%`,
                opacity: [0.08, 0.14, 0.26, 1][i],
                animationDelay: `${i * 130}ms`,
              }}
            />
          ))}
        </div>
      </aside>
      <main className="bg-surface flex flex-col justify-center px-6 py-10 sm:py-16">
        <div className="mx-auto w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
