import Link from "next/link";
import type { ReactNode } from "react";

/** White card with a heading and a short plain-language explanation. */
export function Card({
  title,
  description,
  action,
  children,
  tone = "default",
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  tone?: "default" | "danger";
}) {
  return (
    <section
      className={`rounded-3xl border bg-white p-5 sm:p-6 ${
        tone === "danger" ? "border-red-100" : "border-zinc-200/70"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className={`text-lg font-semibold tracking-tight ${tone === "danger" ? "text-red-700" : ""}`}>
            {title}
          </h2>
          {description && <p className="text-muted mt-1 text-sm leading-6">{description}</p>}
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-muted inline-flex items-center gap-1 text-sm hover:text-zinc-900">
      <span aria-hidden>‹</span> {children}
    </Link>
  );
}

export const inputClass =
  "block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-base outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15";

export const primaryButton =
  "inline-flex items-center justify-center rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:opacity-60";

export const secondaryButton =
  "inline-flex items-center justify-center rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm font-medium transition hover:bg-zinc-50 disabled:opacity-60";
