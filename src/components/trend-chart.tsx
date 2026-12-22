"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";

export interface TrendPoint {
  /** Axis label, e.g. "3. Dez.". */
  label: string;
  value: number;
}

const W = 1000;
const H = 200;

/** Round axis maximum, so the grid lines sit on clean numbers. */
function niceMax(max: number): number {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) {
    const candidate = m * step;
    if (candidate >= max && candidate % 2 === 0) return candidate;
  }
  return 10 * step;
}

/**
 * One measure over time as line with a light area. A crosshair follows the
 * pointer or the arrow keys; the same numbers are in the table below the chart.
 */
export function TrendChart({ points, unit }: { points: TrendPoint[]; unit: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const x = (i: number) => (points.length > 1 ? (i / (points.length - 1)) * 100 : 50);
  const y = (v: number) => 100 - (v / max) * 100;
  const line = points.map((p, i) => `${(x(i) / 100) * W},${(y(p.value) / 100) * H}`).join(" L");
  const format = (n: number) => n.toLocaleString("de-DE");

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - box.left) / box.width;
    setActive(Math.min(points.length - 1, Math.max(0, Math.round(ratio * (points.length - 1)))));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    setActive((a) => Math.min(points.length - 1, Math.max(0, (a ?? points.length - 1) + step)));
  };

  const point = active === null ? undefined : points[active];
  const left = active === null ? 0 : x(active);

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3">
      <div aria-hidden className="text-muted relative w-8 text-right text-[11px] tabular-nums">
        {[max, max / 2, 0].map((t) => (
          <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
            {format(t)}
          </span>
        ))}
      </div>
      <div
        className="relative h-44 touch-pan-y rounded-sm"
        role="img"
        aria-label={
          point
            ? `${point.label}: ${format(point.value)} ${unit}`
            : `${unit} im Verlauf, Pfeiltasten für Werte`
        }
        tabIndex={0}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        {[0, 50, 100].map((t) => (
          <div key={t} className="border-line absolute inset-x-0 border-t" style={{ top: `${t}%` }} />
        ))}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
          aria-hidden
        >
          <path d={`M0,${H} L${line} L${W},${H} Z`} fill="var(--accent)" opacity="0.1" />
          <path
            d={`M${line}`}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {point && (
          <>
            <div
              aria-hidden
              className="bg-line-strong absolute inset-y-0 w-px"
              style={{ left: `${left}%` }}
            />
            <div
              aria-hidden
              className="border-surface bg-accent absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
              style={{ left: `${left}%`, top: `${y(point.value)}%` }}
            />
            <div
              aria-hidden
              className="bg-panel dark:bg-panel-raised pointer-events-none absolute -top-2 z-10 rounded-lg px-3 py-2 text-xs whitespace-nowrap text-white shadow-lg"
              style={left > 60 ? { right: `calc(${100 - left}% + 12px)` } : { left: `calc(${left}% + 12px)` }}
            >
              <span className="block text-sm font-semibold">
                {format(point.value)} {unit}
              </span>
              <span className="text-panel-muted">{point.label}</span>
            </div>
          </>
        )}
      </div>
      <span />
      <div aria-hidden className="text-muted mt-2 flex justify-between text-[11px]">
        {[...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])].map((i) => (
          <span key={i}>{points[i]?.label}</span>
        ))}
      </div>
    </div>
  );
}
