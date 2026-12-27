import type { ReactNode } from "react";
import { BRAND } from "@/lib/brand";
import { Logo } from "./logo";

/** Frame of all pages without login: the logo on the canvas, the content on a sheet. */
export function PublicShell({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="bg-canvas flex min-h-dvh flex-1 flex-col px-4 pt-[env(safe-area-inset-top)] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8">
      <header className="flex h-16 shrink-0 items-center sm:h-20">
        <Logo />
      </header>
      <main
        className={`mx-auto grid w-full flex-1 content-start items-start gap-8 pt-4 sm:content-center sm:pt-0 sm:pb-16 ${
          aside ? "max-w-[25rem] lg:max-w-[56rem] lg:grid-cols-[25rem_1fr] lg:gap-20" : "max-w-[25rem]"
        }`}
      >
        <div className="border-line bg-surface shadow-card animate-rise rounded-3xl border p-6 sm:p-8">
          {children}
        </div>
        {aside}
      </main>
      <p className="text-muted mt-10 text-center text-xs sm:mt-0">
        {BRAND.name} {BRAND.byline}
      </p>
    </div>
  );
}

export const publicTitle = "text-[1.375rem] leading-7 font-semibold tracking-[-0.022em] break-words";
