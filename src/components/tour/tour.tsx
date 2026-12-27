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
  type Ref,
} from "react";
import { Icon } from "@/components/icons";
import { CURSOR_PATH } from "@/components/opening/draw";
import { useOpening } from "@/components/opening/provider";
import { primaryButton, secondaryButton } from "@/components/ui";
import { holdScroll } from "@/lib/hold-scroll";
import type { NavItem } from "@/lib/nav";
import { planHop, type Hop } from "@/lib/tour/hop";
import { EXAMPLE_LEAD_PATH, type TourStep } from "@/lib/tour/steps";
import { markTourSeen } from "./actions";
import { createStage, findVisible, type Scene } from "./stage";

/** The tour only starts by itself on a start page, not over a lead opened from an e-mail. */
const AUTO_START_PATHS = ["/admin", "/dashboard", "/heute", "/leads"];
/** If the highlighted part does not show up in time, the step is explained without it. */
const TARGET_TIMEOUT_MS = 6000;
/** Stop at the menu: the pointer sets off, taps, and the chosen entry stays in view for a moment. */
const POINT_MS = 350;
const TAP_MS = 1600;
/** With a second tap inside the "Mehr" sheet: the first one is quicker, the sheet stays until it was seen. */
const OPEN_MS = 1200;
const SHEET_MS = 300;
const AFTER_TAP_MS = 650;
/** The highlighted part has gone for good, not just while its page is drawn again. */
const LOST_MS = 1000;
const LEAVE_MS = 180;

const TourContext = createContext<() => void>(() => {});

/** Holds the guided tour above all portal pages, so it survives moving between them. */
export function TourProvider({
  steps,
  nav,
  moreMenu,
  home,
  autoStart,
  children,
}: {
  steps: TourStep[];
  /** Menu of this user, to show the way from one section to the next. */
  nav: NavItem[];
  /** Content of the "Mehr" sheet on phones, shown on the way to an entry in it. */
  moreMenu: ReactNode;
  /** Where the tour ends. Not "/": its redirect would show an empty page in between. */
  home: string;
  autoStart: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [offered, setOffered] = useState(false);
  const opening = useOpening();

  const start = useCallback(() => setOpen(true), []);

  if (autoStart && !opening && !offered && AUTO_START_PATHS.includes(pathname)) {
    setOffered(true);
    setOpen(true);
  }

  const close = (finished: boolean) => {
    setOpen(false);
    if (!finished && pathname === EXAMPLE_LEAD_PATH) router.push("/leads");
    markTourSeen()
      .catch(() => {})
      // Only now does the dashboard know that messages may open.
      .then(() => finished && router.push(home));
  };

  return (
    <TourContext value={start}>
      {children}
      {open && <Tour steps={steps} nav={nav} moreMenu={moreMenu} onClose={close} />}
    </TourContext>
  );
}

/** Starts the tour again, from the account menu and the command palette. */
export const useStartTour = () => useContext(TourContext);

/** What the bubble says: a step, or the way to its page. */
interface View {
  index: number;
  hop: Hop | null;
  /** On the way: menu entry shown, "Mehr" sheet open, last tap done and page on its way. */
  phase: "menu" | "sheet" | "tapped";
}

function Tour({
  steps,
  nav,
  moreMenu,
  onClose,
}: {
  steps: TourStep[];
  nav: NavItem[];
  moreMenu: ReactNode;
  onClose: (finished: boolean) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const dim = useRef<SVGPathElement>(null);
  const cover = useRef<SVGPathElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const pointer = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const draw = useRef<((now: number, scene: Scene) => void) | null>(null);

  // `index` is the step asked for, `view` what is on screen: until the page of the next step
  // has loaded, the way there or the previous explanation stays.
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View>({ index: 0, hop: null, phase: "menu" });
  const [leaving, setLeaving] = useState(false);
  /** When the current wait began: for the tap, and after it for the page. */
  const since = useRef(0);
  const seen = useRef(0);

  const step = steps[index]!;
  const current = steps[view.index]!;
  const { hop, phase } = view;
  const tapped = phase === "tapped";
  const waiting = view.index !== index || hop !== null;
  const last = view.index === steps.length - 1;

  // A modal dialog keeps focus and screen readers inside and blocks the page behind it.
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const release = holdScroll(el);
    draw.current = createStage({
      dialog: el,
      dim: dim.current!,
      cover: cover.current!,
      ring: ring.current!,
      bubble: bubble.current!,
      content: content.current!,
      arrow: arrow.current!,
      pointer: pointer.current!,
    });
    draw.current(performance.now(), { target: null, centered: true, pointing: false });
    return () => {
      release();
      el.close();
    };
  }, []);

  useEffect(() => {
    const upcoming = steps[index + 1]?.path;
    if (upcoming) router.prefetch(upcoming);
  }, [index, router, steps]);

  // Every frame: draw what is on screen, and go on once the next part is there.
  useEffect(() => {
    let frame = 0;
    let done = false;
    const locate = (s: TourStep) =>
      s.target && (!s.path || s.path === pathname) ? findVisible(s.target) : null;

    const update = (now: number) => {
      frame = requestAnimationFrame(update);
      const elapsed = performance.now() - since.current;
      // The sheet closes right after the tap in it; the next thing to see is the new page.
      const closing = tapped && elapsed > SHEET_MS;
      const onTheWay = hop?.inSheet && phase !== "menu" ? (closing ? null : hop.inSheet) : hop?.target;
      const target = hop ? onTheWay && findVisible(onTheWay) : locate(current);
      if (target) seen.current = now;
      draw.current!(now, {
        target: target || null,
        // While the next page loads or changes, the bubble waits where it is.
        centered: !hop && (!current.target || (!waiting && now - seen.current > LOST_MS)),
        pointing: hop !== null && (phase === "sheet" || (tapped ? elapsed < 300 : elapsed > POINT_MS)),
      });
      if (!waiting || done) return;

      if (hop && !tapped) {
        const opens = hop.inSheet && phase === "menu";
        if (elapsed < (opens ? OPEN_MS : TAP_MS)) return;
        done = true;
        since.current = performance.now();
        if (opens) return setView({ index, hop, phase: "sheet" });
        setView({ index, hop, phase: "tapped" });
        router.push(step.path!);
        return;
      }
      const arrived = !step.path || step.path === pathname;
      const ready = arrived && (!step.target || locate(step) !== null);
      if ((ready && !(hop && elapsed < AFTER_TAP_MS)) || elapsed > TARGET_TIMEOUT_MS) {
        done = true;
        setView({ index, hop: null, phase: "menu" });
      }
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [current, hop, index, pathname, phase, router, step, tapped, waiting]);

  useEffect(() => {
    (hop ? bubble : nextButton).current?.focus({ preventScroll: true });
  }, [view.index, hop]);

  const leave = (finished: boolean) => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(() => onClose(finished), LEAVE_MS);
  };

  const go = (delta: number) => {
    if (waiting || leaving) return;
    if (index + delta >= steps.length) return leave(true);
    const next = Math.max(0, index + delta);
    if (next === index) return;
    since.current = performance.now();
    setIndex(next);
    const to = steps[next]!.path;
    if (!to || to === pathname) return;
    const way = planHop({
      from: pathname,
      to,
      nav,
      tabBar: findVisible("[data-tab-bar] nav") !== null,
      back: delta < 0,
    });
    if (way && findVisible(way.target)) setView({ index: next, hop: way, phase: "menu" });
    else router.push(to);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" && !last) go(1);
    if (e.key === "ArrowLeft") go(-1);
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="tour-title"
      aria-describedby="tour-text"
      onCancel={(e) => {
        e.preventDefault();
        leave(false);
      }}
      onKeyDown={onKeyDown}
      // Stays above the page while that changes, see globals.css.
      style={{ viewTransitionName: "tour" }}
      className={`text-ink animate-fade fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 transition-opacity outline-none backdrop:bg-transparent ${
        leaving ? "opacity-0" : ""
      }`}
    >
      {hop?.inSheet && <MoreSheet phase={phase}>{moreMenu}</MoreSheet>}
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full fill-black/50">
        <path ref={dim} fillRule="evenodd" />
        <path ref={cover} />
      </svg>
      <div
        ref={ring}
        aria-hidden
        data-tour-spotlight
        // Whoever taps the menu entry themselves does not have to wait for the pointer.
        onClick={() => {
          if (hop && !tapped) since.current = -Infinity;
        }}
        className={`ring-accent absolute top-0 left-0 rounded-2xl ring-2 ${hop ? "cursor-pointer" : "pointer-events-none"}`}
      >
        {phase !== "menu" && <span key={phase} className="tour-tap absolute inset-0 rounded-2xl" />}
      </div>
      <div
        ref={bubble}
        tabIndex={-1}
        className="animate-rise bg-surface border-line shadow-pop absolute top-0 left-0 w-[min(23rem,calc(100vw-1.5rem))] rounded-2xl border outline-none!"
      >
        {/* Tip of the bubble; which two edges have a line depends on the side it is on. */}
        <span
          ref={arrow}
          aria-hidden
          className="bg-surface border-line absolute top-0 left-0 size-5 data-[side=bottom]:border-r data-[side=bottom]:border-b data-[side=left]:border-b data-[side=left]:border-l data-[side=top]:border-t data-[side=top]:border-l"
        />
        {/* Cut off while the bubble grows to the size of the new text. */}
        <div className="bg-surface relative h-full overflow-hidden rounded-2xl">
          <div ref={content} className="p-5">
            <div className="flex items-center justify-between gap-4">
              <p className="text-muted text-xs font-medium tabular-nums">
                Schritt {view.index + 1} von {steps.length}
              </p>
              {(!last || hop) && (
                <button
                  type="button"
                  onClick={() => leave(false)}
                  className="text-muted hover:text-ink -my-2 -mr-2 p-2 text-xs font-medium"
                >
                  Überspringen
                </button>
              )}
            </div>
            <div aria-hidden className="bg-line mt-2.5 h-1 overflow-hidden rounded-full">
              <div
                className="bg-accent h-full origin-left rounded-full transition-transform duration-(--t-entrance) ease-out"
                style={{ transform: `scaleX(${(view.index + 1) / steps.length})` }}
              />
            </div>
            <div aria-live="polite">
              <div key={hop ? "way" : view.index} className="tour-text">
                {hop && <Way hop={hop} opening={tapped} />}
                <h2
                  id="tour-title"
                  className={`${hop ? "mt-3.5" : "mt-4"} text-lg leading-snug font-semibold tracking-[-0.015em]`}
                >
                  {hop ? hop.title : current.title}
                </h2>
                <p id="tour-text" className="text-muted mt-1.5 text-sm leading-6">
                  {hop ? hop.text : current.text}
                </p>
              </div>
            </div>
            {!hop && (
              <div className="mt-5 flex items-center justify-end gap-2">
                {view.index > 0 && (
                  <button type="button" onClick={() => go(-1)} className={secondaryButton}>
                    Zurück
                  </button>
                )}
                <button
                  ref={nextButton}
                  type="button"
                  onClick={() => go(1)}
                  aria-busy={waiting}
                  className={primaryButton}
                >
                  {last ? "Fertig" : "Weiter"}
                  {!last && <Icon name="chevron" className={`size-4 ${waiting ? "animate-pulse" : ""}`} />}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <Pointer ref={pointer} taps={phase} />
    </dialog>
  );
}

/**
 * The "Mehr" sheet as it opens on phones. The real one is a dialog of its own and would lie
 * above the tour, so the tour shows the same content inside itself.
 */
function MoreSheet({ phase, children }: { phase: View["phase"]; children: ReactNode }) {
  // The tap stays in view for a moment before the sheet goes, see SHEET_MS.
  const place = {
    menu: "translate-y-full sm:opacity-0",
    sheet: "",
    tapped: "translate-y-full delay-300 sm:opacity-0",
  }[phase];
  return (
    <div
      aria-hidden
      inert
      data-tour="more-menu"
      className="absolute inset-0 flex items-end justify-center overflow-hidden sm:items-center"
    >
      <div
        className={`bg-surface shadow-pop w-full overflow-hidden rounded-t-2xl pt-5 pb-[env(safe-area-inset-bottom)] transition-[transform,opacity] duration-(--t-modal) ease-out sm:max-w-sm sm:rounded-2xl sm:pt-0 ${place}`}
      >
        {children}
      </div>
    </div>
  );
}

/** From where to where, with the icons of the menu. */
function Way({ hop: { from, to }, opening }: { hop: Hop; opening: boolean }) {
  return (
    <div aria-hidden className="mt-4 flex min-w-0 items-center gap-2 text-[13px] font-medium">
      {from && (
        <>
          <span className="text-muted flex shrink-0 items-center gap-1.5">
            <Icon name={from.icon} className="size-[18px]" /> {from.label}
          </span>
          <Icon name="chevron" className="text-muted size-4 shrink-0" />
        </>
      )}
      <span className="bg-accent-soft text-accent-text flex min-w-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5">
        <Icon name={to.icon} className={`size-[18px] ${opening ? "animate-pulse" : ""}`} />
        <span className="truncate">{to.label}</span>
      </span>
    </div>
  );
}

/** Taps the menu entry: a fingertip next to the tab bar, a mouse pointer next to the sidebar. */
function Pointer({ ref, taps }: { ref: Ref<HTMLDivElement>; taps: View["phase"] }) {
  const press = taps === "menu" ? "" : "tour-press";
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute top-0 left-0 opacity-0">
      <span
        key={taps}
        className={`bg-accent/35 border-accent absolute -top-5 -left-5 size-10 rounded-full border-2 lg:hidden ${press}`}
      />
      <svg
        viewBox="-2 -2 16 21"
        className={`absolute -top-0.5 -left-0.5 h-8 w-6 origin-top-left overflow-visible fill-white stroke-black/70 max-lg:hidden ${press}`}
      >
        <path strokeWidth="1.4" strokeLinejoin="round" d={CURSOR_PATH} />
      </svg>
    </div>
  );
}
