"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCrumbTrail } from "@/components/crumbs";
import { Icon } from "@/components/icons";
import { activeHref, type NavGroup } from "@/lib/nav";

/** Pages without a menu entry; the account menu leads there. */
const OWN_PAGES: Partial<Record<string, string>> = {
  "/konto": "Mein Zugang",
  "/handy": "Push aufs Handy",
};

/** Where am I: section from the address, detail pages add themselves (components/crumbs.tsx). */
export function Breadcrumbs({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const trail = useCrumbTrail();
  const items = groups.flatMap((g) => g.items);
  const section = items.find((i) => i.href === activeHref(pathname, items));
  const root = trail?.parent ?? (section ? { href: section.href, label: section.label } : null);
  const group = groups.find((g) => section && g.items.includes(section))?.label;
  const here = trail?.label ?? OWN_PAGES[pathname] ?? null;

  return (
    <nav aria-label="Sie sind hier" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-[13px]">
        {group && (
          <li className="text-muted flex shrink-0 items-center gap-1">
            {group}
            {root && <Icon name="chevron" className="size-3 opacity-60" />}
          </li>
        )}
        {root && (
          <li className="flex shrink-0 items-center gap-1">
            {here ? (
              <>
                <Link
                  href={root.href}
                  className="text-muted hover:text-ink -mx-1 rounded-md px-1 py-0.5 transition-colors"
                >
                  {root.label}
                </Link>
                <Icon name="chevron" className="text-muted size-3 opacity-60" />
              </>
            ) : (
              <span aria-current="page" className="font-medium">
                {root.label}
              </span>
            )}
          </li>
        )}
        {here && (
          <li key={here} aria-current="page" className="animate-fade min-w-0 truncate font-medium">
            {here}
          </li>
        )}
      </ol>
    </nav>
  );
}
