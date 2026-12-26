import type { ReactNode } from "react";
import { formatPercent } from "@/lib/format";
import { surface } from "./ui";

export interface PipelineStage {
  label: string;
  count: number;
}

/**
 * The one number of a page next to how many leads made it to each stage.
 * The last stage, the order, carries the accent.
 */
export function PipelineHero({
  eyebrow,
  headline,
  children,
  stages,
  footer,
}: {
  eyebrow: string;
  headline: ReactNode;
  children?: ReactNode;
  stages: PipelineStage[];
  footer?: ReactNode;
}) {
  const total = stages[0]?.count ?? 0;
  return (
    <section
      aria-label={eyebrow}
      data-intro="paint"
      className={`${surface} grid gap-x-14 gap-y-7 p-5 sm:p-7 lg:grid-cols-[1fr_1.25fr]`}
    >
      <div className="flex flex-col">
        <p className="text-muted text-[13px] leading-5 font-medium">{eyebrow}</p>
        <p className="mt-1.5 text-[2rem] leading-10 font-semibold tracking-[-0.035em] text-balance sm:text-[2.25rem]">
          {headline}
        </p>
        {children && <div className="text-muted mt-1 max-w-md text-sm leading-6">{children}</div>}
        {footer && <div className="mt-auto pt-6">{footer}</div>}
      </div>
      <ol className="flex flex-col justify-center gap-4" aria-label="Vom Lead zum Auftrag">
        {stages.map((s, i) => {
          const last = i === stages.length - 1;
          return (
            <li key={s.label}>
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span className="text-muted">{s.label}</span>
                <span className="font-semibold tabular-nums">
                  {s.count}
                  {i > 0 && (
                    <span className="text-muted ml-2 inline-block w-10 text-right text-xs font-normal">
                      {formatPercent(s.count, total)}
                    </span>
                  )}
                </span>
              </div>
              <div className="bg-press mt-1.5 h-2 overflow-hidden rounded-full">
                <div
                  className={`animate-grow-x h-full origin-left rounded-full ${last ? "bg-accent" : "bg-ink"}`}
                  style={{
                    width: total > 0 && s.count > 0 ? `${Math.max(1, (s.count / total) * 100)}%` : "0%",
                    opacity: last ? 1 : 0.85 - i * 0.22,
                    animationDelay: `${i * 70}ms`,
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

/** Secondary figures below the headline. */
export function HeroFigures({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="border-line flex flex-wrap gap-x-8 gap-y-3 border-t pt-4">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-muted text-xs">{i.label}</dt>
          <dd className="mt-0.5 text-base font-semibold tracking-tight">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
