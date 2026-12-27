"use client";

import { useId, useRef } from "react";
import { Icon } from "./icons";

/**
 * Question mark that explains a figure on hover, focus or tap. The text is in the top
 * layer, so no card cuts it off, and it is the button's description for screen readers.
 */
export function InfoTip({ label, children }: { label: string; children: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);

  const show = () => {
    const el = tip.current!;
    if (el.matches(":popover-open")) return;
    el.showPopover();
    const box = button.current!.getBoundingClientRect();
    const left = box.left + box.width / 2 - el.offsetWidth / 2;
    const above = box.top - el.offsetHeight - 6;
    el.style.left = `${Math.max(12, Math.min(left, document.documentElement.clientWidth - el.offsetWidth - 12))}px`;
    el.style.top = `${above > 8 ? above : box.bottom + 6}px`;
  };
  const hide = () => {
    if (tip.current!.matches(":popover-open")) tip.current!.hidePopover();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`Erklärung zu ${label}`}
        aria-describedby={id}
        onPointerEnter={show}
        onPointerLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={show}
        onKeyDown={(e) => e.key === "Escape" && hide()}
        className="text-muted/70 hover:text-ink relative z-10 -m-1.5 inline-flex size-6 items-center justify-center rounded-md transition-colors"
      >
        <Icon name="help" className="size-3.5" />
      </button>
      <span
        ref={tip}
        id={id}
        role="tooltip"
        popover="manual"
        className="popover bg-panel shadow-pop fixed inset-auto m-0 w-max max-w-64 rounded-lg px-3 py-2 text-left text-xs leading-[1.125rem] font-normal whitespace-normal text-white"
      >
        {children}
      </span>
    </>
  );
}
