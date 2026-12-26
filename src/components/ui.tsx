import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import { initials } from "@/lib/initials";
import { Crumb } from "./crumbs";
import { Icon, type IconName } from "./icons";

/**
 * Content of a page. Arrives with a short fade and a few pixels of lift while the
 * navigation around it stands still (see "Page transitions" in globals.css).
 */
export function Page({ children, className = "space-y-6" }: { children: ReactNode; className?: string }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      <div className={className}>{children}</div>
    </ViewTransition>
  );
}

/** Title row at the top of every page. `back` also becomes the breadcrumb in the top bar. */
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
      {back && (
        <>
          <Crumb parent={back} label={title} />
          <div className="mb-3 lg:hidden">
            <BackLink href={back.href}>{back.label}</BackLink>
          </div>
        </>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div data-intro="wipe" className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className={h1Class}>{title}</h1>
            {badge}
          </div>
          {subtitle && <p className="text-muted mt-1 text-sm leading-6">{subtitle}</p>}
        </div>
        {actions && (
          <div data-intro="drag" className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

export const h1Class = "text-2xl leading-8 font-semibold tracking-[-0.022em] break-words";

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
    <section data-intro="paint" className={`${surface} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] leading-6 font-semibold tracking-[-0.01em]">{title}</h2>
          {description && (
            <p className="text-muted mt-0.5 max-w-prose text-[13px] leading-5">{description}</p>
          )}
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
      className="group text-muted hover:text-ink -my-1 -ml-1 inline-flex items-center gap-1 py-1 text-sm font-medium transition-colors"
    >
      <Icon name="back" className="size-4 transition-transform group-hover:-translate-x-0.5" /> {children}
    </Link>
  );
}

export interface Stat {
  label: string;
  value: string;
  hint?: ReactNode;
  /** Change against an earlier period; the direction decides the color. */
  delta?: { text: string; direction: "up" | "down" | "flat"; good?: boolean } | null;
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
    <dl className={`${tileGrid} ${columns}`}>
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
          <dd className="mt-1.5 text-2xl leading-none font-semibold tracking-[-0.03em]">{s.value}</dd>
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

/** Change with an arrow. Up is good unless `good` says otherwise, e.g. for waiting times. */
export function Delta({ delta }: { delta: NonNullable<Stat["delta"]> }) {
  const { direction, text } = delta;
  const good = delta.good ?? direction === "up";
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${
        direction === "flat" ? "text-muted" : good ? "text-ok" : "text-bad"
      }`}
    >
      {direction !== "flat" && (
        <Icon name="arrow" className={`size-3.5 ${direction === "down" ? "rotate-90" : ""}`} />
      )}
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

/** Square with the initials of a person or company. */
export function Avatar({ name, className = "size-9" }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`bg-subtle text-muted inline-flex shrink-0 items-center justify-center rounded-lg text-xs font-medium ring-1 ring-black/5 ring-inset dark:ring-white/8 ${className}`}
    >
      {initials(name)}
    </span>
  );
}

/** Says why there is nothing here and what comes next. Without a frame inside other surfaces. */
export function EmptyState({
  title,
  icon = "leads",
  tourId,
  action,
  framed = true,
  children,
}: {
  title: string;
  icon?: IconName;
  /** Marks the box for the guided tour (lib/tour/steps.ts). */
  tourId?: string;
  action?: ReactNode;
  framed?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      data-tour={tourId}
      className={`flex flex-col items-center px-6 text-center ${framed ? `${surface} py-16` : "py-10"}`}
    >
      <span className="border-line bg-subtle text-muted mb-4 flex size-10 items-center justify-center rounded-xl border">
        <Icon name={icon} />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {children && <p className="text-muted mt-1 max-w-sm text-sm leading-6 text-pretty">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Message inside a page: result of an action, a warning, a hint. */
export function Notice({
  tone,
  role,
  children,
}: {
  tone: "ok" | "warn" | "bad" | "info";
  role?: "status" | "alert";
  children: ReactNode;
}) {
  const [box, icon] = NOTICE_TONES[tone];
  return (
    <div
      role={role}
      className={`animate-rise flex items-start gap-3 rounded-xl px-4 py-3 text-sm leading-6 ${box}`}
    >
      <Icon name={icon} className="mt-0.5 size-5" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const NOTICE_TONES = {
  ok: ["bg-ok-soft text-ok", "check"],
  warn: ["bg-warn-soft text-warn", "alert"],
  bad: ["bg-bad-soft text-bad", "alert"],
  info: ["bg-info-soft text-info", "help"],
} as const satisfies Record<string, readonly [string, IconName]>;

/** Error below a form field or form. */
export function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-bad animate-rise flex items-start gap-1.5 text-sm leading-5">
      <Icon name="alert" className="mt-0.5 size-4" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="border-line bg-surface text-muted inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border px-1 font-sans text-[11px] leading-none font-medium">
      {children}
    </kbd>
  );
}

/** Tiles in one box; the gaps between them show through as hairlines. */
export const tileGrid =
  "grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-card";

export const surface = "rounded-2xl border border-line bg-surface shadow-card";

/** Input look without a width, for controls in a toolbar. */
export const controlClass =
  "block rounded-lg border border-line-strong bg-surface px-3 py-2 text-base shadow-control outline-none transition-[border-color,box-shadow] hover:border-muted/50 focus:border-accent focus:ring-3 focus:ring-accent/15 aria-invalid:border-bad sm:text-sm sm:leading-5";

export const inputClass = `${controlClass} w-full`;

/** For <select>; the look of the open menu is in globals.css. */
export const selectClass = `select ${controlClass}`;

const button =
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm leading-5 font-medium select-none transition-[background-color,border-color,color,transform,opacity,box-shadow] active:scale-[0.975] disabled:pointer-events-none disabled:opacity-50";

export const primaryButton = `${button} bg-action px-3.5 py-2 text-on-action shadow-control hover:bg-action-strong`;

/** Only for the one thing that is waiting, e.g. calling a new lead. */
export const signalButton = `${button} bg-accent px-3.5 py-2 text-white shadow-control hover:bg-accent-strong`;

export const secondaryButton = `${button} border border-line-strong bg-surface px-3 py-[7px] shadow-control hover:border-muted/40 hover:bg-subtle`;

export const ghostButton = `${button} px-2.5 py-2 text-muted hover:bg-hover hover:text-ink`;

export const dangerButton = `${button} bg-bad px-3.5 py-2 text-white shadow-control hover:opacity-90 dark:text-background`;

/** Text link inside running text or under a list. */
export const textLink =
  "font-medium underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-current";

/** One option of a segmented control; wrap the options in `SegmentGroup` (glider.tsx). */
export const segment = (active: boolean) =>
  `relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] leading-5 font-medium whitespace-nowrap transition-colors duration-200 ${
    active ? "bg-surface text-ink group-data-ready/glide:bg-transparent" : "text-muted hover:text-ink"
  }`;
