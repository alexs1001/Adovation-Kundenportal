import { follow, settle, spring, type Spring } from "@/lib/tour/motion";
import { placeBubble, scrollNeeded, type Box, type Placement } from "@/lib/tour/position";

/** The drawn parts of the tour. Moved directly, without React, on every frame. */
export interface StageParts {
  dialog: HTMLElement;
  /** Dimming with a hole in it, and the cover that closes the hole. */
  dim: SVGPathElement;
  cover: SVGPathElement;
  ring: HTMLElement;
  bubble: HTMLElement;
  content: HTMLElement;
  arrow: HTMLElement;
  pointer: HTMLElement;
}

export interface Scene {
  /** What is explained. Null: nothing there (yet). */
  target: HTMLElement | null;
  /** No target at all: the bubble stands in the middle. Otherwise it waits where it is. */
  centered: boolean;
  /** Shows a pointer that moves to the target. */
  pointing: boolean;
}

const RADIUS = 16;
/** A new highlight closes in from this far outside. */
const APPROACH = 22;
const ARROW_INSET = 26;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, Math.max(min, max)));

function roundedRect({ left, top, width, height }: Box): string {
  const r = Math.min(RADIUS, width / 2, height / 2);
  return `M${left + r} ${top}h${width - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${height - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - width}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - height}a${r} ${r} 0 0 1 ${r} ${-r}z`;
}

/** Next keeps earlier pages hidden in the DOM and the menu exists twice: take the visible one. */
export function findVisible(selector: string): HTMLElement | null {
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

/**
 * Moves highlight, bubble, arrow and page together. Everything is a spring that follows its
 * goal, so a target that shifts while its page streams in bends the way instead of breaking it.
 */
export function createStage(parts: StageParts): (now: number, scene: Scene) => void {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const hole = { top: spring(0), left: spring(0), width: spring(0), height: spring(0) };
  const bubble = { top: spring(0), left: spring(0), height: spring(0) };
  const scroll = spring(window.scrollY);
  const lit = spring(0);
  const tip = spring(0);
  const pointer = { x: spring(0), y: spring(0), shown: spring(0) };
  let side: Placement["arrow"]["side"] = "top";
  let place: Placement | null = null;
  let known: { el: HTMLElement; pinned: boolean } | null = null;
  let scrollGoal = window.scrollY;
  let last: number | null = null;

  return (now, { target, centered, pointing }) => {
    const seconds = last === null ? 0 : (now - last) / 1000;
    const jump = last === null || still.matches;
    last = now;
    const to = (s: Spring, goal: number, speed?: number) =>
      jump ? settle(s, goal) : follow(s, goal, seconds, speed);

    const viewport = { width: parts.dialog.clientWidth, height: parts.dialog.clientHeight };
    const size = { width: parts.bubble.offsetWidth, height: parts.content.offsetHeight + 2 };

    if (target) {
      if (known?.el !== target) {
        known = { el: target, pinned: isPinned(target) };
        scrollGoal = window.scrollY;
        settle(scroll, scrollGoal);
        if (known.pinned) target.scrollIntoView({ block: "nearest" }); // the menu on low screens
      }
      const { top, left, width, height } = target.getBoundingClientRect();
      const box = { top, left, width, height };
      if (!known.pinned) {
        // Somebody else scrolled, e.g. a new page starts at its top: go on from there.
        if (Math.abs(window.scrollY - scroll.x) > 2) {
          scrollGoal = window.scrollY;
          settle(scroll, scrollGoal);
        }
        const header = findVisible("[data-tour-header]")?.offsetHeight ?? 0;
        const end = document.documentElement.scrollHeight - window.innerHeight;
        const at = (goal: number) => ({ ...box, top: top + window.scrollY - goal });
        scrollGoal = clamp(
          scrollGoal + scrollNeeded(at(scrollGoal), size.height, viewport.height, header + 20),
          0,
          end,
        );
        // Where the target will be: highlight and page arrive there at the same time.
        box.top = at(scrollGoal).top;
        if (scroll.x !== scrollGoal) window.scrollTo(0, to(scroll, scrollGoal));
      }
      place = placeBubble(box, size, viewport);
    } else if (centered) {
      place = null;
    }

    // Highlight. Without a target its place goes dark, and the next one lights up where it is.
    to(lit, target ? 1 : 0, 18);
    if (place && target) {
      const goal = place.hole;
      if (lit.x < 0.25 && !jump) {
        settle(hole.top, goal.top - APPROACH * (1 - lit.x));
        settle(hole.left, goal.left - APPROACH * (1 - lit.x));
        settle(hole.width, goal.width + 2 * APPROACH * (1 - lit.x));
        settle(hole.height, goal.height + 2 * APPROACH * (1 - lit.x));
      } else {
        to(hole.top, goal.top);
        to(hole.left, goal.left);
        to(hole.width, goal.width);
        to(hole.height, goal.height);
      }
    }
    const box = {
      top: hole.top.x,
      left: hole.left.x,
      width: Math.max(0, hole.width.x),
      height: Math.max(0, hole.height.x),
    };
    const whole = `M0 0H${viewport.width}V${viewport.height}H0z`;
    const cut = lit.x > 0.01 ? roundedRect(box) : "";
    parts.dim.setAttribute("d", whole + cut);
    parts.cover.setAttribute("d", cut);
    parts.cover.style.fillOpacity = String(1 - lit.x);
    parts.ring.style.translate = `${box.left}px ${box.top}px`;
    parts.ring.style.width = `${box.width}px`;
    parts.ring.style.height = `${box.height}px`;
    parts.ring.style.opacity = String(lit.x);

    // Bubble: takes the size of its new text on the way.
    const goal = place?.bubble ?? {
      top: (viewport.height - size.height) / 2,
      left: (viewport.width - size.width) / 2,
    };
    to(bubble.top, goal.top);
    to(bubble.left, goal.left);
    to(bubble.height, size.height);
    parts.bubble.style.translate = `${bubble.left.x}px ${bubble.top.x}px`;
    parts.bubble.style.height = `${bubble.height.x}px`;

    // The arrow points at the highlight all the way. To change sides it draws in and comes out again.
    if (place && tip.x < 0.05) side = place.arrow.side;
    to(tip, place && target && place.arrow.side === side ? 1 : 0, 24);
    const along =
      side === "left"
        ? clamp(box.top + box.height / 2 - bubble.top.x, ARROW_INSET, bubble.height.x - ARROW_INSET)
        : clamp(box.left + box.width / 2 - bubble.left.x, ARROW_INSET, size.width - ARROW_INSET);
    const [x, y] = side === "left" ? [0, along] : side === "top" ? [along, 0] : [along, bubble.height.x - 1];
    parts.arrow.dataset.side = side;
    parts.arrow.style.transform = `translate(${x - 11}px, ${y - 11}px) rotate(45deg) scale(${tip.x})`;

    // Pointer: starts at the button that was just tapped.
    if (pointing && target && pointer.shown.x < 0.02) {
      settle(pointer.x, bubble.left.x + size.width - 60);
      settle(pointer.y, bubble.top.x + bubble.height.x - 40);
    }
    to(pointer.shown, pointing && target ? 1 : 0, 16);
    if (pointing && target && place) {
      to(pointer.x, place.hole.left + Math.min(place.hole.width / 2, 110), 8);
      to(pointer.y, place.hole.top + place.hole.height / 2, 8);
    }
    parts.pointer.style.translate = `${pointer.x.x}px ${pointer.y.x}px`;
    parts.pointer.style.opacity = String(pointer.shown.x);
  };
}
