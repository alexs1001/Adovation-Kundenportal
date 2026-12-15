"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ admin }: { admin: boolean }) {
  const pathname = usePathname();
  const items = [
    ...(admin ? [{ href: "/admin", label: "Kunden" }] : []),
    { href: "/leads", label: "Leads" },
    { href: "/reports", label: "Auswertung" },
  ];
  return (
    <nav className="flex flex-1 items-center gap-1 text-sm">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 font-medium transition ${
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
