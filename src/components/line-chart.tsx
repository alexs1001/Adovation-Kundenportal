"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { known, niceMax, resample, smoothPath } from "@/lib/chart";
import { formatMetric, type MetricKind } from "@/lib/metrics";
import { easeOut, reducedMotion } from "./animated-value";

const W = 1000;
const H = 240;
const MORPH_MS = 420;

interface Lines {
  current: number[];
  previous: number[];
}

/** Moves the drawn lines from what they show now to the new values. */
function useMorph(target: Lines, key: string): Lines {
  const [lines, setLines] = useState(target);
  const shown = useRef(target);
  const latest = useRef(target);
  const first = useRef(true);
  useEffect(() => {
    latest.current = target;
  });

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const to = latest.current;
    const from: Lines = {
      current: resample(shown.current.current, to.current.length),
      previous: resample(shown.current.previous, to.previous.length),
    };
    const duration = reducedMotion() ? 0 : MORPH_MS;
    let frame = 0;
    let began = 0;
    const step = (now: number) => {
      began ||= now;
      const t = duration === 0 ? 1 : Math.min(1, (now - began) / duration);
      const e = easeOut(t);
      const mix = (a: number[], b: number[]) => b.map((v, i) => a[i]! + (v - a[i]!) * e);
      shown.current =
        t === 1 ? to : { current: mix(from.current, to.current), previous: mix(from.previous, to.previous) };
      setLines(shown.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key]);

  return lines;
}

export interface LineChartProps {
  /** Label per position on the axis, e.g. "3. Dez.". */
  labels: string[];
  /** null: not there yet (rest of today). */
  current: (number | null)[];
  previous?: (number | null)[];
  previousLabels?: string[];
  kind?: MetricKind;
  /** Name of the measure, e.g. "Leads". */
  unit: string;
  height?: string;
}

/**
 * One measure over time as a line with a light area, the period before as a thin gray
 * line. A crosshair follows pointer, finger or arrow keys. The same numbers belong in a
 * table next to the chart.
 */
export function LineChart({
  labels,
  current,
  previous = [],
  previousLabels = [],
  kind = "int",
  unit,
  height = "h-44",
}: LineChartProps) {
  const gradient = useId();
  const [active, setActive] = useState<number | null>(null);
  const count = labels.length;
  const values = known(current);
  const before = known(previous);
  const max = niceMax(Math.max(0, ...values, ...before));

  const share = (list: number[]) => list.map((v) => v / max);
  const lines = useMorph(
    { current: share(values), previous: share(before) },
    `${unit}|${max}|${values.join()}|${before.join()}`,
  );

  const x = (i: number) => (count > 1 ? (i / (count - 1)) * 100 : 50);
  const path = (list: number[]) => smoothPath(list.map((v, i) => [(x(i) / 100) * W, (1 - v) * H] as const));
  const line = path(lines.current);
  const end = (x(lines.current.length - 1) / 100) * W;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - box.left) / box.width;
    setActive(Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1)))));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    e.preventDefault();
    setActive((a) => Math.min(count - 1, Math.max(0, (a ?? values.length) + step)));
  };

  const at = active !== null && active < count ? active : null;
  const left = at === null ? 0 : x(at);
  const value = at === null ? undefined : values[at];
  const old = at === null ? undefined : before[at];
  const text = (v: number | undefined) => (v === undefined ? "–" : formatMetric(v, kind));

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3">
      <div aria-hidden className="text-muted relative text-right text-[11px] tabular-nums">
        {/* Keeps the column as wide as its widest number. */}
        <span className="invisible block h-0">{formatMetric(max, kind)}</span>
        {[1, 0.5, 0].map((t) => (
          <span
            key={t}
            className="absolute right-0 -translate-y-1/2 whitespace-nowrap"
            style={{ top: `${(1 - t) * 100}%` }}
          >
            {formatMetric(max * t, kind)}
          </span>
        ))}
      </div>
      <div
        className={`relative cursor-crosshair touch-pan-y rounded-sm ${height}`}
        role="img"
        aria-label={
          at === null
            ? `${unit} im Verlauf, Pfeiltasten für Werte`
            : `${labels[at]}: ${text(value)} ${unit}${old === undefined ? "" : `, davor ${text(old)}`}`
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
          className="animate-reveal absolute inset-0 size-full overflow-visible"
          aria-hidden
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          {lines.previous.length > 1 && (
            <path
              d={path(lines.previous)}
              fill="none"
              stroke="var(--compare)"
              strokeOpacity="0.6"
              strokeWidth="1.5"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {lines.current.length > 1 && (
            <>
              <path d={`${line} L${end},${H} L0,${H} Z`} fill={`url(#${gradient})`} />
              <path
                d={line}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>
        {/* A single known value (just after midnight) has no line yet. */}
        {lines.current.length === 1 && at === null && (
          <Dot left={x(0)} top={(1 - lines.current[0]!) * 100} color="bg-accent" />
        )}
        {at !== null && (
          <>
            <div
              aria-hidden
              className="bg-line-strong absolute inset-y-0 w-px"
              style={{ left: `${left}%` }}
            />
            {old !== undefined && <Dot left={left} top={(1 - old / max) * 100} color="bg-compare" />}
            {value !== undefined && <Dot left={left} top={(1 - value / max) * 100} color="bg-accent" />}
            <div
              aria-hidden
              className="bg-panel pointer-events-none absolute -top-1 z-10 rounded-lg px-3 py-2 text-xs whitespace-nowrap text-white shadow-lg"
              style={left > 55 ? { right: `calc(${100 - left}% + 12px)` } : { left: `calc(${left}% + 12px)` }}
            >
              <TooltipRow color="bg-accent" value={text(value)} label={labels[at] ?? ""} strong />
              {before.length > 0 && old !== undefined && (
                <TooltipRow color="bg-compare" value={text(old)} label={previousLabels[at] ?? "davor"} />
              )}
            </div>
          </>
        )}
      </div>
      <span />
      <AxisLabels labels={labels} />
    </div>
  );
}

function Dot({ left, top, color }: { left: number; top: number; color: string }) {
  return (
    <span
      aria-hidden
      className={`ring-surface absolute size-2.5 -translate-1/2 rounded-full ring-2 ${color}`}
      style={{ left: `${left}%`, top: `${top}%` }}
    />
  );
}

function TooltipRow({
  color,
  value,
  label,
  strong = false,
}: {
  color: string;
  value: string;
  label: string;
  strong?: boolean;
}) {
  return (
    <span className="flex items-center gap-2 leading-5">
      <span className={`h-0.5 w-2.5 rounded-full ${color}`} />
      <span className={`tabular-nums ${strong ? "text-sm font-semibold" : "font-medium"}`}>{value}</span>
      <span className="text-panel-muted ml-auto pl-3">{label}</span>
    </span>
  );
}

/** As many labels as fit: three on phones, up to seven on wide screens. */
function AxisLabels({ labels }: { labels: string[] }) {
  const pick = (n: number) => {
    const steps = Math.min(n, labels.length);
    if (steps < 2) return [0];
    return [
      ...new Set(
        Array.from({ length: steps }, (_, i) => Math.round((i * (labels.length - 1)) / (steps - 1))),
      ),
    ];
  };
  return (
    <>
      {(
        [
          [3, "sm:hidden"],
          [6, "max-sm:hidden"],
        ] as const
      ).map(([n, visible]) => (
        <div key={n} aria-hidden className={`text-muted relative mt-2 h-4 text-[11px] ${visible}`}>
          {pick(n).map((i) => {
            const left = labels.length > 1 ? (i / (labels.length - 1)) * 100 : 0;
            return (
              <span
                key={i}
                className="absolute whitespace-nowrap tabular-nums"
                style={{ left: `${left}%`, transform: `translateX(-${left}%)` }}
              >
                {labels[i]}
              </span>
            );
          })}
        </div>
      ))}
    </>
  );
}
