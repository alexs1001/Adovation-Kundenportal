"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useMemo,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";

const PendingContext = createContext<{ pending: boolean; navigate: (href: string) => void } | null>(null);

/**
 * Filters and the content they change. A filter navigates inside a transition, so the
 * old numbers stay on screen, slightly dimmed, until the new ones are there.
 */
export function PendingRegion({ children, className }: { children: ReactNode; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const value = useMemo(
    () => ({
      pending,
      navigate: (href: string) => start(() => router.replace(href, { scroll: false })),
    }),
    [pending, router],
  );
  return (
    <PendingContext value={value}>
      <div className={className} aria-busy={pending}>
        {children}
      </div>
    </PendingContext>
  );
}

export function usePendingNavigation() {
  const region = useContext(PendingContext);
  if (!region) throw new Error("usePendingNavigation needs a PendingRegion around it");
  return region;
}

export function PendingContent({ children, className = "" }: { children: ReactNode; className?: string }) {
  const { pending } = usePendingNavigation();
  return (
    <div className={`transition-opacity duration-200 ${pending ? "opacity-55 delay-75" : ""} ${className}`}>
      {children}
    </div>
  );
}

/** Filter option as a link: works like any link, but keeps the page while the new data loads. */
export function FilterLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { navigate } = usePendingNavigation();
  return (
    <Link
      {...props}
      href={href}
      scroll={false}
      onNavigate={(e) => {
        e.preventDefault();
        navigate(href);
      }}
    />
  );
}
