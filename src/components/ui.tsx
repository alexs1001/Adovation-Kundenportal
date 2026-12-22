import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./icons";

/** Title row at the top of every page. */
export function PageHeader({
  title,
  subtitle,
  back,
  badge,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div>
      {back && <BackLink href={back.href}>{back.label}</BackLink>}
      <div className={`flex flex-wrap items-end justify-between gap-x-4 gap-y-4 ${back ? "mt-3" : ""}`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.025em] break-words">
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && <p className="text-muted mt-1 text-sm leading-6">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Surface with a heading and a short plain-language explanation. */
export function Card({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`${surface} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-[-0.01em]">{title}</h2>
          {description && <p className="text-muted mt-1 max-w-prose text-[13px] leading-5">{description}</p>}
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="text-muted hover:text-ink -ml-1 inline-flex items-center gap-1 text-sm font-medium"
    >
      <Icon name="back" className="size-4" /> {children}
    </Link>
  );
}

export interface Stat {
  label: string;
  value: string;
  hint?: ReactNode;
  /** Change against an earlier period; the direction decides the color. */
  delta?: { text: string; direction: "up" | "down" | "flat" } | null;
  /** Draws attention, e.g. to leads nobody has called yet. */
  highlight?: boolean;
}

/** Key figures in one strip, separated by hairlines. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  const columns =
    { 3: "sm:grid-cols-3", 4: "sm:grid-cols-4", 5: "lg:grid-cols-5", 6: "sm:grid-cols-3 xl:grid-cols-6" }[
      stats.length
    ] ?? "sm:grid-cols-3";
  return (
    <dl className={`bg-line grid grid-cols-2 gap-px overflow-hidden ${surface} ${columns}`}>
      {stats.map((s, i) => (
        <div
          key={s.label}
          className={`bg-surface px-4 py-4 sm:px-5 ${
            stats.length % 2 === 1 && i === stats.length - 1
              ? stats.length === 3
                ? "col-span-2 sm:col-span-1"
                : "col-span-2 lg:col-span-1"
              : ""
          }`}
        >
          <dt className="text-muted flex items-center gap-1.5 text-[13px] font-medium">
            {s.highlight && <span aria-hidden className="bg-accent size-1.5 rounded-full" />}
            {s.label}
          </dt>
          <dd className="mt-1.5 text-[1.625rem] leading-none font-semibold tracking-[-0.03em]">{s.value}</dd>
          {s.delta && (
            <dd className="mt-2 text-xs tabular-nums">
              <Delta delta={s.delta} />
            </dd>
          )}
          {s.hint && <dd className="text-muted mt-1.5 text-xs leading-4">{s.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Delta({ delta }: { delta: NonNullable<Stat["delta"]> }) {
  const { direction, text } = delta;
  return (
    <span
      className={`font-medium ${direction === "up" ? "text-ok" : direction === "down" ? "text-bad" : "text-muted"}`}
    >
      <span aria-hidden>{direction === "up" ? "▲ " : direction === "down" ? "▼ " : ""}</span>
      {text}
    </span>
  );
}

const PILL_TONES = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  neutral: "bg-subtle text-muted",
} as const;

/** Small state label with a dot, e.g. "Aktiv". */
export function Pill({ tone, children }: { tone: keyof typeof PILL_TONES; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs leading-none font-medium ${PILL_TONES[tone]}`}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** Square with the initials of a person or company; "panel" is for the dark sidebar. */
export function Avatar({ name, tone = "default" }: { name: string; tone?: "default" | "panel" }) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = (words.length > 1 ? words[0]![0]! + words[1]![0]! : name.slice(0, 2)).toUpperCase();
  return (
    <span
      aria-hidden
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold ${
        tone === "panel" ? "border-panel-line bg-panel-raised text-white" : "border-line bg-subtle text-muted"
      }`}
    >
      {initials}
    </span>
  );
}

export function EmptyState({
  title,
  tourId,
  children,
}: {
  title: string;
  /** Marks the box for the guided tour (lib/tour/steps.ts). */
  tourId?: string;
  children?: ReactNode;
}) {
  return (
    <div data-tour={tourId} className={`${surface} px-6 py-14 text-center`}>
      <p className="font-medium">{title}</p>
      {children && <p className="text-muted mx-auto mt-1 max-w-sm text-sm leading-6">{children}</p>}
    </div>
  );
}

export const surface = "rounded-2xl border border-line bg-surface shadow-card";

/** Input look without a width, for controls in a toolbar. */
export const controlClass =
  "block rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-base outline-none transition focus:border-accent focus:ring-3 focus:ring-accent/20 sm:text-sm";

export const inputClass = `${controlClass} w-full`;

const button =
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition active:translate-y-px disabled:opacity-60";

export const primaryButton = `${button} bg-accent px-4 py-2.5 text-white hover:bg-accent-strong`;

export const secondaryButton = `${button} border border-line-strong bg-surface px-3.5 py-2.5 hover:bg-subtle`;

export const dangerButton = `${button} bg-bad px-4 py-2.5 text-white hover:opacity-90 dark:text-background`;

/** One option of a segmented control; wrap the options in `segmentGroup`. */
export const segment = (active: boolean) =>
  `shrink-0 cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition ${
    active ? "bg-surface text-ink shadow-sm ring-1 ring-line dark:bg-line" : "text-muted hover:text-ink"
  }`;

export const segmentGroup =
  "inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-line/60 p-1 dark:bg-subtle";
