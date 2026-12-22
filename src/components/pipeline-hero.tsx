import type { ReactNode } from "react";
import { formatPercent } from "@/lib/format";

export interface PipelineStage {
  label: string;
  count: number;
}

/**
 * Dark lead panel of a page: the one sentence or number that matters now, next
 * to how many leads made it to each stage. The last stage carries the accent.
 */
export function PipelineHero({
  eyebrow,
  headline,
  children,
  stages,
  footer,
  compactOnPhones = false,
}: {
  eyebrow: string;
  headline: ReactNode;
  children?: ReactNode;
  stages: PipelineStage[];
  footer?: ReactNode;
  /** Phones only show the message, so the list below starts on the first screen. */
  compactOnPhones?: boolean;
}) {
  const total = stages[0]?.count ?? 0;
  return (
    <section
      aria-label={eyebrow}
      className="bg-panel dark:border-line grid gap-x-12 gap-y-7 overflow-hidden rounded-2xl p-5 text-white sm:p-8 lg:grid-cols-[1fr_1.15fr] dark:border"
    >
      <div className="flex flex-col">
        <p className="text-panel-muted text-sm font-medium">{eyebrow}</p>
        <p className="mt-2 text-[2rem] leading-[1.1] font-semibold tracking-[-0.035em] text-balance sm:text-[2.75rem]">
          {headline}
        </p>
        {children && <div className="text-panel-muted mt-3 max-w-md text-sm leading-6">{children}</div>}
        {footer && <div className={`mt-auto pt-6 ${compactOnPhones ? "max-sm:hidden" : ""}`}>{footer}</div>}
      </div>
      <ol
        className={`flex flex-col justify-center gap-3 ${compactOnPhones ? "max-sm:hidden" : ""}`}
        aria-label="Vom Lead zum Auftrag"
      >
        {stages.map((s, i) => {
          const last = i === stages.length - 1;
          return (
            <li key={s.label}>
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span className="text-panel-muted">{s.label}</span>
                <span className="font-semibold tabular-nums">
                  {s.count}
                  {i > 0 && (
                    <span className="text-panel-muted ml-2 inline-block w-10 text-right text-xs font-normal">
                      {formatPercent(s.count, total)}
                    </span>
                  )}
                </span>
              </div>
              <div className="bg-panel-raised mt-1.5 h-3 sm:h-4">
                <div
                  className={`animate-grow-x h-full origin-left ${last ? "bg-accent" : "bg-white"}`}
                  style={{
                    width: total > 0 && s.count > 0 ? `${Math.max(1, (s.count / total) * 100)}%` : "0%",
                    opacity: last ? 1 : 1 - i * 0.28,
                    animationDelay: `${i * 90}ms`,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Secondary figures inside the dark panel. */
export function HeroFigures({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="border-panel-line flex flex-wrap gap-x-8 gap-y-3 border-t pt-4">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-panel-muted text-xs">{i.label}</dt>
          <dd className="mt-0.5 text-lg font-semibold tracking-tight">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
