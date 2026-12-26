"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

/** Lets a sheet be pulled down by its handle; far or fast enough closes it. */
export function useSheetDrag(close: () => void) {
  const start = useRef<{ y: number; t: number } | null>(null);
  const sheet = (e: PointerEvent<HTMLElement>) => e.currentTarget.closest<HTMLElement>(".sheet");

  const end = (e: PointerEvent<HTMLElement>) => {
    const el = sheet(e);
    if (!start.current || !el) return;
    const dy = e.clientY - start.current.y;
    const speed = dy / Math.max(1, e.timeStamp - start.current.t);
    start.current = null;
    delete el.dataset.dragging;
    if (e.type === "pointerup" && (dy > 90 || (dy > 24 && speed > 0.5))) close();
    el.style.removeProperty("--drag");
  };

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      start.current = { y: e.clientY, t: e.timeStamp };
      e.currentTarget.setPointerCapture(e.pointerId);
      const el = sheet(e);
      if (el) el.dataset.dragging = "";
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (!start.current) return;
      sheet(e)?.style.setProperty("--drag", `${Math.max(0, e.clientY - start.current.y)}px`);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

/** Grip at the top of a bottom sheet. Only on phones; there are other ways to close. */
export function SheetHandle({ onClose }: { onClose: () => void }) {
  const drag = useSheetDrag(onClose);
  return (
    <div {...drag} aria-hidden className="-mb-2 flex h-7 touch-none items-center justify-center sm:hidden">
      <span className="bg-line-strong h-1 w-9 rounded-full" />
    </div>
  );
}

/**
 * Dialog in the middle of the screen, bottom sheet on phones. Built on the native
 * <dialog>: focus stays inside and returns afterwards, Escape closes, the page behind
 * is inert. It stays mounted, so closing is animated too.
 */
export function Modal({
  open,
  onClose,
  labelledBy,
  label,
  className = "sm:max-w-md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current!;
    if (open && !el.open) {
      // The page behind stops scrolling; its scrollbar leaves a gap of the same width, so nothing jumps.
      const root = document.documentElement;
      root.style.setProperty("--scrollbar", `${window.innerWidth - root.clientWidth}px`);
      el.showModal();
    }
    if (!open && el.open) el.close();
  }, [open]);
  // Leaving the page (it stays hidden in the DOM) must not leave a dialog open.
  useEffect(() => {
    const el = ref.current!;
    return () => el.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-label={label}
      onClose={onClose}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
        if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) onClose();
      }}
      className={`modal sheet bg-surface text-ink shadow-pop m-auto w-full max-w-none overflow-hidden rounded-2xl outline-none max-sm:mb-0 max-sm:max-h-[88dvh] max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)] ${className}`}
    >
      <SheetHandle onClose={onClose} />
      {children}
    </dialog>
  );
}
