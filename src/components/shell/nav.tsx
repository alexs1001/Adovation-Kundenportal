"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Glider } from "@/components/glider";
import { Icon } from "@/components/icons";
import { isOpenChat } from "./page-frame";
import { activeHref, type NavCounter, type NavGroup, type NavItem } from "@/lib/nav";

/** Numbers next to the entries, loaded by the layout. */
export type NavCounters = Record<NavCounter, ReactNode>;

/** The icon breathes while the next page is on its way: the tap has registered. */
function NavIcon({ item, className }: { item: NavItem; className: string }) {
  const { pending } = useLinkStatus();
  return (
    <Icon
      name={item.icon}
      className={`${className} transition-[color,opacity] ${pending ? "animate-pulse" : ""}`}
    />
  );
}

/** Name of an icon-only control, shown beside it while the sidebar is collapsed. */
export function RailTooltip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="bg-panel rail:flex pointer-events-none absolute left-full z-30 ml-3 hidden origin-left scale-95 items-center rounded-md px-2 py-1 text-xs whitespace-nowrap text-white opacity-0 shadow-lg transition-[opacity,transform] duration-150 group-hover:scale-100 group-hover:opacity-100 group-hover:delay-100 group-focus-visible:scale-100 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

/** Main navigation in the sidebar. */
export function SidebarNav({ groups, counters }: { groups: NavGroup[]; counters: NavCounters }) {
  const pathname = usePathname();
  const active = activeHref(
    pathname,
    groups.flatMap((g) => g.items),
  );
  return (
    <nav aria-label="Hauptmenü" data-tour="nav" data-intro="paint">
      <Glider
        className="space-y-5"
        indicator="rounded-lg bg-surface shadow-control ring-1 ring-black/5 dark:bg-subtle dark:ring-white/6"
      >
        {groups.map((group) => (
          <div key={group.label ?? "start"} className="space-y-0.5">
            {group.label && (
              <p className="text-muted relative flex h-6 items-center px-2.5 text-xs">
                <span className="rail:opacity-0 transition-opacity duration-150">{group.label}</span>
                <span
                  aria-hidden
                  className="bg-line-strong rail:opacity-100 absolute inset-x-2.5 top-1/2 h-px opacity-0 transition-opacity"
                />
              </p>
            )}
            {group.items.map((item) => {
              const current = item.href === active;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={`group relative z-10 flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors ${
                    current
                      ? "text-ink bg-surface dark:bg-subtle group-data-ready/glide:bg-transparent"
                      : "text-muted hover:bg-hover hover:text-ink"
                  }`}
                >
                  <NavIcon item={item} className={`size-[18px] ${current ? "text-accent" : ""}`} />
                  <span className="rail:opacity-0 min-w-0 flex-1 truncate transition-opacity duration-150">
                    {item.label}
                  </span>
                  {item.counter && (
                    <span className="rail:absolute rail:top-0.5 rail:right-0.5 flex transition-none">
                      {counters[item.counter]}
                    </span>
                  )}
                  <RailTooltip>{item.label}</RailTooltip>
                </Link>
              );
            })}
          </div>
        ))}
      </Glider>
    </nav>
  );
}

/** Floating tab bar on phones and tablets: the main sections and everything else under "Mehr". */
export function TabBar({
  groups,
  counters,
  more,
}: {
  groups: NavGroup[];
  counters: NavCounters;
  more: ReactNode;
}) {
  const pathname = usePathname();
  const items = groups.flatMap((g) => g.items);
  const tabs = items.filter((i) => !i.secondary);
  // The board belongs to "Leads" here, it has no tab of its own.
  const entry = activeHref(pathname, items);
  const active = entry === "/leads/board" ? "/leads" : entry;
  // An open chat needs the whole screen for the messages and the keyboard.
  if (isOpenChat(pathname)) return null;
  return (
    <div
      data-tab-bar
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <nav
        aria-label="Hauptmenü"
        data-tour="nav"
        data-intro="drag"
        // On the blurred element itself: on a parent it would cut the blur off from the page.
        style={{ viewTransitionName: "app-tabbar" }}
        className="bg-surface/94 shadow-pop pointer-events-auto w-full max-w-md rounded-[20px] p-1.5 backdrop-blur-xl backdrop-saturate-150"
      >
        <Glider className="flex" indicator="rounded-[14px] bg-press">
          {tabs.map((item) => {
            const current = item.href === active;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`relative z-10 flex h-[50px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[14px] text-[11px] leading-none font-medium transition-[color,transform] active:scale-95 ${
                  current ? "text-ink" : "text-muted"
                }`}
              >
                <span className="relative">
                  <NavIcon item={item} className={`size-[21px] ${current ? "text-accent" : ""}`} />
                  {item.counter && (
                    <span className="absolute -top-1.5 left-3.5 flex">{counters[item.counter]}</span>
                  )}
                </span>
                <span className="max-w-full truncate px-0.5">{item.short ?? item.label}</span>
              </Link>
            );
          })}
          {more}
        </Glider>
      </nav>
    </div>
  );
}
