"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export interface NavItem {
  href: string;
  label: string;
  /** Shorter label for the bottom bar on phones. */
  short?: string;
  icon: IconName;
  /** Extra content, e.g. the number of new leads. */
  badge?: ReactNode;
}

/** Thin bar that shows the click has registered while the next page loads. */
function Pending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`bg-accent absolute inset-x-3 bottom-0 h-0.5 origin-left rounded-full transition duration-700 ${
        pending ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0"
      }`}
    />
  );
}

/** Main navigation: list in the dark sidebar, tab bar at the bottom on phones. */
export function NavLinks({ items, variant }: { items: NavItem[]; variant: "sidebar" | "tabs" }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  if (variant === "tabs") {
    return (
      <nav
        aria-label="Hauptmenü"
        data-tour="nav"
        className="border-line bg-surface fixed inset-x-0 bottom-0 z-20 flex border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium ${
                active ? "text-accent-text" : "text-muted"
              }`}
            >
              <span className="relative">
                <Icon name={item.icon} className="size-[22px]" />
                {item.badge && <span className="absolute -top-1.5 left-3.5">{item.badge}</span>}
              </span>
              {item.short ?? item.label}
              <Pending />
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Hauptmenü" data-tour="nav" className="space-y-0.5">
      {items.map((item) => {
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              active
                ? "bg-panel-raised text-white"
                : "text-panel-muted hover:bg-panel-raised/60 hover:text-white"
            }`}
          >
            <Icon name={item.icon} className={active ? "text-accent size-5" : "size-5"} />
            <span className="flex-1">{item.label}</span>
            {item.badge}
            <Pending />
          </Link>
        );
      })}
    </nav>
  );
}
