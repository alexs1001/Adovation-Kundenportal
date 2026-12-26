"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { SheetHandle } from "./modal";

const GAP = 6;
const EDGE = 12;

/**
 * Button with a floating panel, a bottom sheet on phones. Uses the native popover:
 * outside clicks and Escape close it, and it is never cut off by its surroundings.
 */
export function Popover({
  label,
  trigger,
  triggerClass,
  triggerTour,
  side = "bottom",
  align = "start",
  className = "",
  children,
}: {
  /** Accessible name of the panel, and of the button unless its content says it already. */
  label: string;
  trigger: ReactNode;
  triggerClass: string;
  triggerTour?: string;
  side?: "top" | "bottom";
  align?: "start" | "end";
  className?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const close = () => document.getElementById(id)?.hidePopover();

  useEffect(() => {
    const el = panel.current;
    return () => {
      if (el?.matches(":popover-open")) el.hidePopover();
    };
  }, [pathname]);

  const place = () => {
    const el = panel.current!;
    el.style.cssText = "";
    if (window.innerWidth < 640) return; // sheet, placed by its classes
    const box = button.current!.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = el;
    const wanted = align === "start" ? box.left : box.right - w;
    const left = Math.max(EDGE, Math.min(wanted, document.documentElement.clientWidth - w - EDGE));
    const up = side === "top" || (box.bottom + GAP + h > window.innerHeight && box.top - GAP - h > 0);
    el.style.left = `${left}px`;
    el.style.top = `${up ? box.top - GAP - h : box.bottom + GAP}px`;
    el.style.setProperty("--origin", `${up ? "bottom" : "top"} ${align === "start" ? "left" : "right"}`);
  };

  useEffect(() => {
    const onMove = () => {
      if (panel.current?.matches(":popover-open")) place();
    };
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, { passive: true });
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove);
    };
  });

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-haspopup="dialog"
        data-tour={triggerTour}
        className={triggerClass}
      >
        {trigger}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={label}
        onToggle={(e) => {
          button.current!.dataset.open = String(e.newState === "open");
        }}
        onBeforeToggle={(e) => {
          // Measured in the next frame: only then is the panel laid out.
          if (e.newState === "open") requestAnimationFrame(place);
        }}
        className={`popover sheet bg-surface text-ink shadow-pop fixed m-0 max-w-none overflow-hidden rounded-xl p-0 outline-none max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[88dvh] max-sm:w-full max-sm:overflow-y-auto max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-auto ${className}`}
      >
        <SheetHandle onClose={close} />
        {typeof children === "function" ? children(close) : children}
      </div>
    </>
  );
}
