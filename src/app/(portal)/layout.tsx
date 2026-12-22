import Link from "next/link";
import { Suspense } from "react";
import { AccountMenu } from "@/components/account-menu";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { NavLinks, type NavItem } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme";
import { TourButton, TourProvider } from "@/components/tour/tour";
import { Avatar } from "@/components/ui";
import { requireSession, type Session } from "@/lib/auth";
import { getLeadStats } from "@/lib/leads/queries";
import { tourSteps } from "@/lib/tour/steps";

// Every page here depends on the logged-in user, so there is no static shell to prerender.
export const instant = false;

/** Number of leads nobody has worked on yet, next to "Leads" in the menu. */
async function NewLeadsBadge({ clientId }: { clientId: string | null }) {
  const stats = await getLeadStats(clientId).catch(() => []);
  const count = stats.reduce((sum, s) => sum + s.newCount, 0);
  if (count === 0) return null;
  return (
    <span className="bg-accent inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-semibold text-white tabular-nums">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> neu</span>
    </span>
  );
}

function navItems(session: Session): NavItem[] {
  const admin = session.profile.role === "admin";
  const items: NavItem[] = [
    {
      href: "/leads",
      label: "Leads",
      icon: "leads",
      badge: (
        <Suspense fallback={null}>
          <NewLeadsBadge clientId={admin ? null : session.profile.client_id} />
        </Suspense>
      ),
    },
  ];
  if (admin) items.unshift({ href: "/admin", label: "Kunden", icon: "clients" });
  if (session.features.reports) items.push({ href: "/reports", label: "Auswertung", icon: "reports" });
  if (!admin && session.features.performance) {
    items.push({ href: "/performance", label: "Page-Performance", short: "Seiten", icon: "performance" });
  }
  return items;
}

const accountRow =
  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-panel-muted transition hover:bg-panel-raised hover:text-white";

/** Password, theme and sign-out; in the sidebar and in the account menu on phones. */
function AccountLinks({ hasPassword }: { hasPassword: boolean }) {
  return (
    <>
      <Link href="/konto" className={accountRow}>
        <Icon name="key" /> {hasPassword ? "Passwort ändern" : "Passwort festlegen"}
      </Link>
      <ThemeToggle className={accountRow} />
      <form action="/auth/signout" method="post">
        <button type="submit" className={accountRow}>
          <Icon name="logout" /> Abmelden
        </button>
      </form>
    </>
  );
}

export default async function PortalLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  const items = navItems(session);
  const organisation = session.clientName ?? (admin ? "Team Adovation" : "Mein Zugang");

  const identity = (
    <div className="flex min-w-0 items-center gap-3 px-3">
      <Avatar name={organisation} tone="panel" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">{organisation}</p>
        <p className="text-panel-muted truncate text-xs">{session.email}</p>
      </div>
    </div>
  );

  const shell = (
    <div className="flex min-h-full flex-1 flex-col">
      <aside className="bg-panel dark:border-line fixed inset-y-0 left-0 z-20 hidden w-64 flex-col overflow-y-auto px-3 pt-6 pb-4 text-white lg:flex dark:border-r">
        <Link href="/" aria-label="Startseite" className="mx-3 mb-9 self-start">
          <Logo />
        </Link>
        <NavLinks items={items} variant="sidebar" />
        <div className="mt-auto pt-6 pb-2">
          <TourButton className={accountRow} />
        </div>
        <div data-tour="account" className="border-panel-line space-y-3 border-t pt-4">
          {identity}
          <div>
            <AccountLinks hasPassword={session.hasPassword} />
          </div>
        </div>
      </aside>

      <header
        data-tour-header
        className="bg-panel sticky top-0 z-20 flex items-center justify-between px-4 py-3 text-white lg:hidden"
      >
        <Link href="/" aria-label="Startseite">
          <Logo />
        </Link>
        <div className="flex items-center gap-1">
          <TourButton
            compact
            className="text-panel-muted flex size-10 items-center justify-center rounded-lg hover:text-white"
          />
          <div data-tour="account">
            <AccountMenu trigger={<Avatar name={organisation} tone="panel" />}>
              {identity}
              <div className="border-panel-line mt-4 border-t pt-2">
                <AccountLinks hasPassword={session.hasPassword} />
              </div>
            </AccountMenu>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-24 lg:pb-12 lg:pl-64">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-9">{children}</div>
      </main>
      <NavLinks items={items} variant="tabs" />
    </div>
  );

  return (
    <TourProvider steps={tourSteps({ admin, nav: items.map((i) => i.href) })} autoStart={!session.tourSeen}>
      {shell}
    </TourProvider>
  );
}
