import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icons";
import { Logo, LogoMark } from "@/components/logo";
import { MoreTab, SidebarAccount, type Identity } from "@/components/shell/account";
import { CommandPalette, SearchTrigger } from "@/components/shell/command-palette";
import { MobileSearchButton } from "@/components/shell/mobile-search-button";
import { SidebarNav, TabBar } from "@/components/shell/nav";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Breadcrumbs } from "@/components/shell/top-bar";
import { OpeningProvider } from "@/components/opening/provider";
import { DemoBadge } from "@/components/demo-badge";
import { ToastProvider } from "@/components/toast";
import { TourProvider } from "@/components/tour/tour";
import { requireSession } from "@/lib/auth";
import { getLeadStats } from "@/lib/leads/queries";
import { homeHref, navGroups } from "@/lib/nav";
import { tourSteps } from "@/lib/tour/steps";

// Every page here depends on the logged-in user, so there is no static shell to prerender.
export const instant = false;

/** Number of leads nobody has worked on yet, next to "Leads" in the menu. */
async function NewLeadsBadge({ clientId }: { clientId: string | null }) {
  const stats = await getLeadStats(clientId).catch(() => []);
  const count = stats.reduce((sum, s) => sum + s.newCount, 0);
  if (count === 0) return null;
  return (
    <span className="bg-accent animate-pop inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[11px] leading-none font-semibold text-white tabular-nums">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> neu</span>
    </span>
  );
}

/**
 * Frame of the portal. The navigation lies on the canvas; on wide screens the page is a
 * sheet on top of it. Sidebar and bars persist across pages, only the content changes.
 */
export default async function PortalLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  const groups = navGroups({ admin, ...session.features });
  const organisation = session.clientName ?? (admin ? "Team Adovation" : "Mein Zugang");
  const identity: Identity = {
    name: session.displayName ?? session.email ?? organisation,
    email: session.email,
    organisation,
    demo: session.demo,
  };
  const counter = (
    <Suspense fallback={null}>
      <NewLeadsBadge clientId={admin ? null : session.profile.client_id} />
    </Suspense>
  );

  return (
    <OpeningProvider>
      <TourProvider
        steps={tourSteps({
          admin,
          demo: session.demo,
          nav: groups.flatMap((g) => g.items.map((i) => i.href)),
        })}
        home={homeHref(admin)}
        autoStart={!session.tourSeen}
      >
        <ToastProvider>
          <div className="lg:bg-canvas flex min-h-full flex-1 flex-col">
            <a
              href="#inhalt"
              className="bg-action text-on-action sr-only z-50 rounded-lg px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
            >
              Zum Inhalt springen
            </a>

            <aside className="fixed inset-y-0 left-0 z-20 hidden w-(--sidebar) flex-col px-3 pt-5 pb-3 transition-[width] duration-(--t-modal) ease-out lg:flex">
              <Link
                href="/"
                aria-label="Startseite"
                data-intro-logo
                className="relative mb-7 flex h-8 items-center overflow-hidden rounded-md px-1.5"
              >
                <Logo className="rail:opacity-0 transition-opacity duration-150" />
                <LogoMark className="rail:opacity-100 absolute left-1.5 h-7 w-auto opacity-0 transition-opacity duration-150" />
              </Link>
              <SidebarNav groups={groups} counter={counter} />
              <div data-intro="drag" className="mt-auto pt-4">
                <SidebarAccount identity={identity} />
              </div>
            </aside>

            <header
              data-tour-header
              style={{ viewTransitionName: "app-topbar" }}
              className="bg-background/94 lg:border-line lg:border-b-line/70 sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-4 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 transition-[margin] duration-(--t-modal) ease-out sm:px-6 lg:mt-2 lg:mr-2 lg:ml-(--sidebar) lg:h-12 lg:rounded-t-2xl lg:border lg:pr-2 lg:pl-3"
            >
              <Link href="/" aria-label="Startseite" data-intro-logo className="lg:hidden">
                <Logo />
              </Link>
              <div data-intro="drag" className="flex items-center gap-2 lg:hidden">
                {session.demo && <DemoBadge />}
                <MobileSearchButton>
                  <Icon name="search" />
                </MobileSearchButton>
              </div>
              <div data-intro="wipe" className="hidden min-w-0 items-center gap-2.5 lg:flex">
                <SidebarToggle className="text-muted hover:bg-hover hover:text-ink flex size-8 items-center justify-center rounded-lg transition-colors" />
                <span aria-hidden className="bg-line-strong h-4 w-px" />
                <Breadcrumbs groups={groups} />
              </div>
              <div data-intro="drag" className="hidden items-center gap-3 lg:flex">
                {session.demo && <DemoBadge />}
                <SearchTrigger />
              </div>
            </header>

            <main
              id="inhalt"
              tabIndex={-1}
              className="bg-background lg:border-line flex-1 pb-28 transition-[margin] duration-(--t-modal) ease-out outline-none lg:mr-2 lg:mb-2 lg:ml-(--sidebar) lg:rounded-b-2xl lg:border lg:border-t-0 lg:pb-14"
            >
              <div className="mx-auto w-full max-w-[76rem] px-4 pt-4 sm:px-6 sm:pt-6 lg:px-10 lg:pt-9">
                {children}
              </div>
            </main>

            <TabBar
              groups={groups}
              counter={counter}
              more={<MoreTab identity={identity} groups={groups} />}
            />
          </div>
          <CommandPalette groups={groups} admin={admin} />
        </ToastProvider>
      </TourProvider>
    </OpeningProvider>
  );
}
