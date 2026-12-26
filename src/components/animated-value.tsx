"use client";

import { useEffect, useRef, useState } from "react";
import { formatMetric, type MetricKind } from "@/lib/metrics";

const TWEEN_MS = 420;
export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const easeOut = (t: number) => 1 - (1 - t) ** 4;

/**
 * Key figure. Its digits rise into place on arrival (CSS only, so the server sends the
 * real number); when the value changes later, it counts from the old to the new one.
 */
export function AnimatedValue({ value, kind }: { value: number | null; kind: MetricKind }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  // Only the first arrival is animated; coming back to the page later shows the numbers at once.
  useEffect(() => {
    const t = setTimeout(() => (document.documentElement.dataset.entered = ""), 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const animate = start !== null && value !== null && !reducedMotion();
    let frame = 0;
    let began = 0;
    const step = (now: number) => {
      began ||= now;
      const t = animate ? Math.min(1, (now - began) / TWEEN_MS) : 1;
      const next = t === 1 ? value : start! + (value! - start!) * easeOut(t);
      from.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <>
      <span className="sr-only">{formatMetric(value, kind)}</span>
      <span aria-hidden className="inline-flex whitespace-pre">
        {[...formatMetric(shown, kind)].map((char, i) => (
          <span key={i} className="animate-digit" style={{ animationDelay: `${i * 28}ms` }}>
            {char}
          </span>
        ))}
      </span>
    </>
  );
}
