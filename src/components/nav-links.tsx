"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({
  admin,
  reports = true,
  performance = false,
}: {
  admin: boolean;
  reports?: boolean;
  performance?: boolean;
}) {
  const pathname = usePathname();
  const items = [
    ...(admin ? [{ href: "/admin", label: "Kunden" }] : []),
    { href: "/leads", label: "Leads" },
    ...(reports ? [{ href: "/reports", label: "Auswertung" }] : []),
    ...(performance ? [{ href: "/performance", label: "Page-Performance" }] : []),
  ];
  // On phones the links get their own row under logo and sign-out, so the header never overflows.
  return (
    <nav className="order-last flex w-full items-center gap-1 overflow-x-auto text-sm sm:order-none sm:w-auto sm:flex-1">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 rounded-full px-3.5 py-1.5 font-medium transition ${
              active ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
