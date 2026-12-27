"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { Popover } from "@/components/popover";
import { ThemeSwitch } from "@/components/theme";
import { useStartTour } from "@/components/tour/tour";
import { Avatar } from "@/components/ui";
import { activeHref, type NavGroup } from "@/lib/nav";
import { openCommandPalette } from "./command-palette";
import { RailTooltip } from "./nav";

export interface Identity {
  /** Person, or the e-mail address if no name is known. */
  name: string;
  email: string | null;
  organisation: string;
  /** Admins get a shortcut into the demo. */
  admin?: boolean;
  /** In the demo there is nobody to sign out. */
  demo?: boolean;
}

const row =
  "flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm font-medium transition-colors hover:bg-hover active:bg-press sm:min-h-9 [&>svg]:text-muted";

function Person({ identity }: { identity: Identity }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-2.5 py-2">
      <Avatar name={identity.organisation} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{identity.organisation}</p>
        <p className="text-muted truncate text-xs">{identity.email}</p>
      </div>
    </div>
  );
}

/** Password, push, theme, tour and sign-out; the same rows in the sidebar menu and in the sheet. */
function AccountRows({ close, identity }: { close: () => void; identity: Identity }) {
  const { admin, demo } = identity;
  const startTour = useStartTour();
  return (
    <>
      <Link href="/konto" onClick={close} className={row}>
        <Icon name="user" className="size-[18px]" /> Mein Zugang
      </Link>
      <Link href="/handy" onClick={close} className={row}>
        <Icon name="bell" className="size-[18px]" /> Push aufs Handy
      </Link>
      <button
        type="button"
        onClick={() => {
          close();
          startTour();
        }}
        className={row}
      >
        <Icon name="help" className="size-[18px]" /> Rundgang starten
      </button>
      {admin && (
        // Not a <Link>: prefetching it would already switch this browser to the demo.
        // The login stays; "Demo beenden" leads back to the administration.
        <a href="/demo" onClick={close} className={row}>
          <Icon name="play" className="size-[18px]" /> Demo öffnen
        </a>
      )}
      <ThemeSwitch className={row} />
      <div className="bg-line mx-2.5 my-1 h-px" />
      <form action="/auth/signout" method="post">
        <button type="submit" className={row}>
          <Icon name="logout" className="size-[18px]" /> {demo ? "Demo beenden" : "Abmelden"}
        </button>
      </form>
    </>
  );
}

/** Account area at the bottom of the sidebar. */
export function SidebarAccount({ identity }: { identity: Identity }) {
  return (
    <Popover
      label="Konto"
      side="top"
      className="sm:w-64"
      triggerTour="account"
      triggerClass="group relative flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-hover data-[open=true]:bg-press"
      trigger={
        <>
          <Avatar name={identity.name} className="bg-surface size-8" />
          <span className="rail:opacity-0 min-w-0 flex-1 transition-opacity duration-150">
            <span className="block truncate text-[13px] leading-4 font-medium">{identity.name}</span>
            <span className="text-muted mt-0.5 block truncate text-xs leading-4">
              {identity.organisation}
            </span>
          </span>
          <Icon name="updown" className="text-muted rail:opacity-0 size-4 transition-opacity" />
          <RailTooltip>Konto</RailTooltip>
        </>
      }
    >
      {(close) => (
        <div className="p-1.5">
          <Person identity={identity} />
          <div className="bg-line mx-2.5 my-1 h-px" />
          <AccountRows close={close} identity={identity} />
        </div>
      )}
    </Popover>
  );
}

/** Content of the "Mehr" sheet. The guided tour shows it too, to point at an entry in it. */
export function MoreMenu({
  identity,
  groups,
  close = () => {},
}: {
  identity: Identity;
  groups: NavGroup[];
  close?: () => void;
}) {
  const pathname = usePathname();
  const items = groups.flatMap((g) => g.items);
  const active = activeHref(pathname, items);
  return (
    <div className="max-h-[80dvh] overflow-y-auto p-3 pt-2 sm:p-2">
      <Person identity={identity} />
      <button
        type="button"
        onClick={() => {
          close();
          openCommandPalette();
        }}
        className="border-line-strong text-muted my-2 flex h-11 w-full items-center gap-3 rounded-lg border px-3 text-sm sm:h-10"
      >
        <Icon name="search" className="size-[18px]" /> Leads und Seiten suchen
      </button>
      {items
        .filter((i) => i.secondary)
        .map((i) => (
          <Link
            key={i.href}
            href={i.href}
            onClick={close}
            aria-current={i.href === active ? "page" : undefined}
            className={row}
          >
            <Icon name={i.icon} className="size-[18px]" /> {i.label}
          </Link>
        ))}
      <AccountRows close={close} identity={identity} />
    </div>
  );
}

/** Last tab on phones: a sheet with everything that has no tab of its own. */
export function MoreTab({ identity, groups }: { identity: Identity; groups: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [openedOn, setOpenedOn] = useState(pathname);
  if (openedOn !== pathname) {
    setOpenedOn(pathname);
    setOpen(false);
  }
  const close = () => setOpen(false);
  const items = groups.flatMap((g) => g.items);
  const active = activeHref(pathname, items);
  const here = active !== "/leads/board" && items.some((i) => i.secondary && i.href === active);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        data-tour="account"
        // Entries without a tab live here. The board counts as "Leads", see TabBar.
        aria-current={here ? "true" : undefined}
        className="text-muted aria-[current]:text-ink aria-[current]:[&>svg]:text-accent relative z-10 flex h-[50px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[14px] text-[11px] leading-none font-medium transition-[color,transform] active:scale-95"
      >
        <Icon name="more" className="size-[21px]" />
        Mehr
      </button>
      <Modal open={open} onClose={close} label="Mehr" className="sm:max-w-sm">
        <MoreMenu identity={identity} groups={groups} close={close} />
      </Modal>
    </>
  );
}
