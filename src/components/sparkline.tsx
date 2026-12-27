"use client";

import { useState, type PointerEvent } from "react";
import { smoothPath } from "@/lib/chart";
import { formatMetric, type MetricKind } from "@/lib/metrics";

export interface SparkPoint {
  label: string;
  value: number;
}

const W = 200;
const H = 32;

/** Small trend without axes. The value under the pointer appears above the line. */
export function Sparkline({ points, kind }: { points: SparkPoint[]; kind: MetricKind }) {
  const [active, setActive] = useState<number | null>(null);
  // Two points only make a straight line, which would look like a trend.
  if (points.length < 3) return <span aria-hidden className="block h-8" />;

  const max = Math.max(...points.map((p) => p.value), Number.EPSILON);
  const at = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => 2 + (1 - v / max) * (H - 4);
  const line = smoothPath(points.map((p, i) => [at(i), y(p.value)] as const));
  const index = active !== null && active < points.length ? active : null;
  const point = index === null ? null : points[index]!;

  const onMove = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType === "touch") return; // a tap opens the details behind the tile
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (points.length - 1));
    setActive(Math.min(points.length - 1, Math.max(0, i)));
  };

  return (
    <span
      aria-hidden
      className="relative block h-8"
      onPointerMove={onMove}
      onPointerLeave={() => setActive(null)}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="animate-reveal text-compare group-hover/tile:text-accent absolute inset-0 size-full overflow-visible transition-colors duration-200"
      >
        <path d={`${line} L${W},${H} L0,${H} Z`} fill="currentColor" opacity="0.1" />
        <path
          d={line}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {point && index !== null && (
        <>
          <span
            className="bg-accent ring-surface absolute size-2 -translate-1/2 rounded-full ring-2"
            style={{ left: `${(at(index) / W) * 100}%`, top: `${(y(point.value) / H) * 100}%` }}
          />
          <span
            className="bg-panel absolute bottom-full z-20 mb-2 rounded-md px-2 py-1 text-[11px] leading-4 whitespace-nowrap text-white shadow-lg"
            style={{
              left: `${(at(index) / W) * 100}%`,
              transform: `translateX(-${(at(index) / W) * 100}%)`,
            }}
          >
            <span className="font-semibold tabular-nums">{formatMetric(point.value, kind)}</span>
            <span className="text-panel-muted ml-1.5">{point.label}</span>
          </span>
        </>
      )}
    </span>
  );
}
