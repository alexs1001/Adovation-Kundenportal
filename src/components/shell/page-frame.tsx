"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const isChat = (pathname: string) => pathname === "/chat" || pathname.startsWith("/chat/");
/** A single conversation, not the list of all of them. */
export const isOpenChat = (pathname: string) => pathname.startsWith("/chat/");

/** Content area next to the navigation. The chat fills it and scrolls by itself. */
export function PageFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const chat = isChat(pathname);
  return (
    <main
      id="inhalt"
      tabIndex={-1}
      className={`bg-background lg:border-line flex-1 transition-[margin] duration-(--t-modal) ease-out outline-none lg:mr-2 lg:mb-2 lg:ml-(--sidebar) lg:rounded-b-2xl lg:border lg:border-t-0 ${
        chat ? "lg:overflow-hidden" : "pb-28 lg:pb-14"
      }`}
    >
      {chat ? (
        children
      ) : (
        <div className="mx-auto w-full max-w-[76rem] px-4 pt-4 sm:px-6 sm:pt-6 lg:px-10 lg:pt-9">
          {children}
        </div>
      )}
    </main>
  );
}
