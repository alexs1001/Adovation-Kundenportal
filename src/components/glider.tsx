"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

const ACTIVE = '[aria-current]:not([aria-current="false"]), [aria-pressed="true"]';

/**
 * Group of links or buttons whose highlight moves to the active one instead of jumping.
 * It follows `aria-current` / `aria-pressed`, so the items need no extra wiring.
 * Until it has measured, the active item shows its own background (see `segment` in ui.tsx).
 */
export function Glider({
  children,
  className = "",
  indicator,
}: {
  children: ReactNode;
  className?: string;
  /** Look of the moving highlight. */
  indicator: string;
}) {
  const group = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const root = group.current!;
    const el = mark.current!;
    let last = "";

    const place = () => {
      const active = root.querySelector<HTMLElement>(ACTIVE);
      if (!active || active.offsetWidth === 0) {
        el.style.opacity = "0";
        last = "";
        return;
      }
      let x = 0;
      let y = 0;
      for (let n: HTMLElement | null = active; n && n !== root; n = n.offsetParent as HTMLElement | null) {
        x += n.offsetLeft;
        y += n.offsetTop;
      }
      const next = `${x},${y},${active.offsetWidth},${active.offsetHeight}`;
      if (next === last) return;
      // The first position is set without motion, there is nothing to come from.
      el.style.transitionProperty = last === "" ? "none" : "";
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.width = `${active.offsetWidth}px`;
      el.style.height = `${active.offsetHeight}px`;
      el.style.opacity = "1";
      last = next;
      root.dataset.ready = "";

      // Keep the active option in view when the group scrolls sideways.
      const scroller = root.parentElement;
      if (scroller && scroller.scrollWidth > scroller.clientWidth) {
        const start = x - 24;
        const end = x + active.offsetWidth + 24 - scroller.clientWidth;
        if (scroller.scrollLeft > start) scroller.scrollTo({ left: start, behavior: "smooth" });
        else if (scroller.scrollLeft < end) scroller.scrollTo({ left: end, behavior: "smooth" });
      }
    };

    place();
    const attributes = new MutationObserver(place);
    attributes.observe(root, {
      subtree: true,
      childList: true,
      attributeFilter: ["aria-current", "aria-pressed"],
    });
    const size = new ResizeObserver(place);
    size.observe(root);
    return () => {
      attributes.disconnect();
      size.disconnect();
      delete root.dataset.ready;
    };
  }, []);

  return (
    <div ref={group} className={`group/glide relative ${className}`}>
      <span
        ref={mark}
        aria-hidden
        className={`ease-spring pointer-events-none absolute top-0 left-0 opacity-0 transition-[transform,width,height] duration-(--t-move) ${indicator}`}
      />
      {children}
    </div>
  );
}

/** Segmented control: period, view, status. Scrolls sideways when it does not fit. */
export function SegmentGroup({
  label,
  as: Tag = "div",
  tourId,
  children,
}: {
  label: string;
  as?: "div" | "nav";
  tourId?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      role={Tag === "div" ? "group" : undefined}
      aria-label={label}
      data-tour={tourId}
      className="bg-press dark:bg-subtle w-fit max-w-full [scrollbar-width:none] overflow-x-auto rounded-lg p-0.5"
    >
      <Glider
        className="flex w-max gap-0.5"
        indicator="rounded-md bg-surface shadow-control ring-1 ring-black/5 dark:bg-line-strong/70 dark:ring-white/5"
      >
        {children}
      </Glider>
    </Tag>
  );
}
