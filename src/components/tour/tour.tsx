"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { DemoIntro } from "@/components/demo-intro/demo-intro";
import { Icon } from "@/components/icons";
import { primaryButton, secondaryButton } from "@/components/ui";
import { placeBubble, scrollNeeded, type Placement } from "@/lib/tour/position";
import { EXAMPLE_LEAD_PATH, type TourStep } from "@/lib/tour/steps";
import { markTourSeen } from "./actions";

/** The tour only starts by itself on a start page, not over a lead opened from an e-mail. */
const AUTO_START_PATHS = ["/admin", "/dashboard", "/heute", "/leads"];
/** If the highlighted part does not show up in time, the step is explained without it. */
const TARGET_TIMEOUT_MS = 6000;

const TourContext = createContext<() => void>(() => {});

/** Holds the guided tour above all portal pages, so it survives moving between them. */
export function TourProvider({
  steps,
  autoStart,
  opening = false,
  children,
}: {
  steps: TourStep[];
  autoStart: boolean;
  /** Demo only: the dashboard is put together by cursors before the tour starts. */
  opening?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [offered, setOffered] = useState(false);
  // Decided once: it belongs to opening the link, not to coming back to the dashboard later.
  const [playing, setPlaying] = useState(opening && autoStart && pathname === "/dashboard");
  const endOpening = useCallback(() => setPlaying(false), []);

  const start = useCallback(() => setOpen(true), []);

  if (autoStart && !playing && !offered && AUTO_START_PATHS.includes(pathname)) {
    setOffered(true);
    setOpen(true);
  }

  const close = (finished: boolean) => {
    setOpen(false);
    if (!finished && pathname === EXAMPLE_LEAD_PATH) router.push("/leads");
    markTourSeen()
      .catch(() => {})
      // Only now does the dashboard know that messages may open.
      .then(() => finished && router.push("/"));
  };

  return (
    <TourContext value={start}>
      {children}
      {playing && <DemoIntro onDone={endOpening} />}
      {open && <Tour steps={steps} onClose={close} />}
    </TourContext>
  );
}

/** Starts the tour again, from the account menu and the command palette. */
export const useStartTour = () => useContext(TourContext);

/** Next keeps earlier pages hidden in the DOM and the menu exists twice: take the visible one. */
function findVisible(selector: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const { width, height } = el.getBoundingClientRect();
    if (width > 0 && height > 0) return el;
  }
  return null;
}

/** Parts of the sidebar, header and tab bar stay in place when the page scrolls. */
function isPinned(el: HTMLElement): boolean {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    if (["fixed", "sticky"].includes(getComputedStyle(node).position)) return true;
  }
  return false;
}

function Tour({ steps, onClose }: { steps: TourStep[]; onClose: (finished: boolean) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);

  // `index` is the step asked for, `shown` the one on screen: until the next page
  // has loaded, the previous explanation stays.
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState<{ index: number; place: Placement | null }>({ index: 0, place: null });
  const step = steps[index]!;
  const current = steps[shown.index]!;
  const waiting = shown.index !== index;
  const last = shown.index === steps.length - 1;

  // A modal dialog keeps focus and screen readers inside and blocks the page behind it.
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const root = document.documentElement;
    const { overflow, paddingRight } = root.style;
    // Keeps the place of the scrollbar, so the page does not jump sideways.
    root.style.paddingRight = `${window.innerWidth - root.clientWidth}px`;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      root.style.paddingRight = paddingRight;
      el.close();
    };
  }, []);

  useEffect(() => {
    if (step.path && step.path !== pathname) router.push(step.path);
    // Only when the step changes, not on every navigation it causes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => {
    const upcoming = steps[index + 1]?.path;
    if (upcoming) router.prefetch(upcoming);
  }, [index, router, steps]);

  // Follow the highlighted part every frame: pages stream in and shift while the tour is open.
  useEffect(() => {
    const started = performance.now();
    let frame = 0;
    let previous = "";
    let pinnedShown = false;

    const show = (place: Placement | null) => {
      const key = JSON.stringify(place);
      if (key === previous) return;
      previous = key;
      setShown({ index, place });
    };

    const update = () => {
      frame = requestAnimationFrame(update);
      if (!step.target) return show(null);
      const el = !step.path || step.path === pathname ? findVisible(step.target) : null;
      if (!el) {
        if (performance.now() - started > TARGET_TIMEOUT_MS) show(null);
        return;
      }
      const size = { width: bubble.current!.offsetWidth, height: bubble.current!.offsetHeight };
      const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight };
      if (!isPinned(el)) {
        const header = findVisible("[data-tour-header]")?.offsetHeight ?? 0;
        window.scrollBy(
          0,
          scrollNeeded(el.getBoundingClientRect(), size.height, viewport.height, header + 20),
        );
      } else if (!pinnedShown) {
        pinnedShown = true;
        el.scrollIntoView({ block: "nearest" }); // the sidebar scrolls on low screens
      }
      const { top, left, width, height } = el.getBoundingClientRect();
      show(placeBubble({ top, left, width, height }, size, viewport));
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [index, pathname, step]);

  useEffect(() => {
    nextButton.current?.focus({ preventScroll: true });
  }, [shown.index]);

  const go = (delta: number) => {
    if (waiting) return;
    if (index + delta >= steps.length) return onClose(true);
    setIndex(Math.max(0, index + delta));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" && !last) go(1);
    if (e.key === "ArrowLeft") go(-1);
  };

  const { place } = shown;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="tour-title"
      aria-describedby="tour-text"
      onCancel={(e) => {
        e.preventDefault();
        onClose(false);
      }}
      onKeyDown={onKeyDown}
      className={`text-ink fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden p-0 backdrop:bg-transparent ${
        place ? "bg-transparent" : "bg-black/50"
      }`}
    >
      {place && (
        <div
          aria-hidden
          data-tour-spotlight
          className="ring-accent ease-spring pointer-events-none absolute rounded-2xl shadow-[0_0_0_200vmax_rgb(0_0_0/0.5)] ring-2 transition-all duration-(--t-move)"
          style={place.hole}
        />
      )}
      <div
        ref={bubble}
        className={`animate-rise bg-surface border-line shadow-pop absolute w-[min(23rem,calc(100vw-1.5rem))] rounded-2xl border p-5 ${
          place ? "ease-spring transition-[top,left] duration-(--t-move)" : "inset-0 m-auto h-fit"
        }`}
        style={place?.bubble}
      >
        {place && <Arrow {...place.arrow} />}
        <div className="flex items-center justify-between gap-4">
          <p className="text-muted text-xs font-medium tabular-nums">
            Schritt {shown.index + 1} von {steps.length}
          </p>
          {!last && (
            <button
              type="button"
              onClick={() => onClose(false)}
              className="text-muted hover:text-ink -my-2 -mr-2 p-2 text-xs font-medium"
            >
              Überspringen
            </button>
          )}
        </div>
        <div aria-hidden className="bg-line mt-2.5 h-1 overflow-hidden rounded-full">
          <div
            className="bg-accent h-full rounded-full transition-[width] duration-300"
            style={{ width: `${((shown.index + 1) / steps.length) * 100}%` }}
          />
        </div>
        <div aria-live="polite">
          <h2 id="tour-title" className="mt-4 text-lg leading-snug font-semibold tracking-[-0.015em]">
            {current.title}
          </h2>
          <p id="tour-text" className="text-muted mt-1.5 text-sm leading-6">
            {current.text}
          </p>
        </div>
        <div className="mt-5 flex items-center justify-end gap-2">
          {shown.index > 0 && (
            <button type="button" onClick={() => go(-1)} className={secondaryButton}>
              Zurück
            </button>
          )}
          <button
            ref={nextButton}
            type="button"
            onClick={() => go(1)}
            aria-busy={waiting}
            className={`${primaryButton} ${waiting ? "opacity-60" : ""}`}
          >
            {last ? "Fertig" : "Weiter"}
            {!last && <Icon name="chevron" className="size-4" />}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Tip of the bubble, pointing at the highlighted part. */
function Arrow({ side, offset }: Placement["arrow"]) {
  const edge = {
    top: "-top-[11px] border-t border-l",
    bottom: "-bottom-[11px] border-r border-b",
    left: "-left-[11px] border-b border-l",
  }[side];
  return (
    <span
      aria-hidden
      className={`bg-surface border-line absolute size-5 rotate-45 ${edge}`}
      style={side === "left" ? { top: offset - 10 } : { left: offset - 10 }}
    />
  );
}
