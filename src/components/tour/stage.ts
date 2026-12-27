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

/** The page counts as standing still after this long, but not before the scrolling could start. */
const REST_MS = 140;
const START_MS = 300;
/** Smaller deviations than this are not worth moving the page again. */
const TOLERANCE = 8;
const MAX_SCROLLS = 4;

/**
 * Brings one target into view and returns where on the screen its top will be. The browser does
 * the scrolling, in one go: Safari on the iPhone reports the position late and in whole pixels,
 * so moving the page frame by frame and checking `scrollY` in between never comes to rest there.
 * Only measured boxes are used here, and a target can move the page a few times at most.
 */
function createScroll() {
  let scrolls = 0;
  let startedAt = -Infinity;
  let restSince = 0;
  let lastTop = NaN;
  let goalTop: number | null = null;

  return (
    now: number,
    box: Box,
    bubbleHeight: number,
    viewportHeight: number,
    instantly: boolean,
  ): number => {
    if (!(Math.abs(box.top - lastTop) < 0.5)) restSince = now;
    lastTop = box.top;
    const first = scrolls === 0 && startedAt === -Infinity;
    if (!first && (now - startedAt < START_MS || now - restSince < REST_MS)) return goalTop ?? box.top;

    if (scrolls < MAX_SCROLLS) {
      const header = findVisible("[data-tour-header]")?.offsetHeight ?? 0;
      // The root element itself is only as tall as the screen; its content is the page.
      const root = document.documentElement;
      const pageTop = root.getBoundingClientRect().top;
      const distance = clamp(
        scrollNeeded(box, bubbleHeight, viewportHeight, header + 20),
        Math.min(0, pageTop),
        Math.max(0, pageTop + root.scrollHeight - window.innerHeight),
      );
      if (first || Math.abs(distance) > TOLERANCE) {
        startedAt = now;
        if (Math.abs(distance) > 1) {
          scrolls++;
          window.scrollBy({ top: distance, behavior: instantly ? "instant" : "smooth" });
        }
        goalTop = box.top - distance;
        return goalTop;
      }
    }
    // At rest: where it really is, without following every fraction of a pixel.
    if (goalTop === null || Math.abs(box.top - goalTop) > 1) goalTop = box.top;
    return goalTop;
  };
}

/**
 * Moves highlight, bubble, arrow and page together. Everything is a spring that follows its
 * goal, so a target that shifts while its page streams in bends the way instead of breaking it.
 */
export function createStage(parts: StageParts): (now: number, scene: Scene) => void {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const hole = { top: spring(0), left: spring(0), width: spring(0), height: spring(0) };
  const bubble = { top: spring(0), left: spring(0), height: spring(0) };
  const lit = spring(0);
  const tip = spring(0);
  const pointer = { x: spring(0), y: spring(0), shown: spring(0) };
  let side: Placement["arrow"]["side"] = "top";
  let place: Placement | null = null;
  let known: { el: HTMLElement; pinned: boolean } | null = null;
  let follower = createScroll();
  // At rest nothing is written, so the phone has nothing to draw either.
  const written = new Map<string, string>();
  const write = (name: string, value: string, apply: (value: string) => void) => {
    if (written.get(name) === value) return;
    written.set(name, value);
    apply(value);
  };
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
        follower = createScroll();
        // The menu on low screens. What the tour shows itself is already in view.
        if (known.pinned && !parts.dialog.contains(target)) target.scrollIntoView({ block: "nearest" });
      }
      const { top, left, width, height } = target.getBoundingClientRect();
      const box = { top, left, width, height };
      if (!known.pinned) box.top = follower(now, box, size.height, viewport.height, still.matches);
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
    write("dim", whole + cut, (v) => parts.dim.setAttribute("d", v));
    write("cover", cut, (v) => parts.cover.setAttribute("d", v));
    write("cover.fillOpacity", String(1 - lit.x), (v) => (parts.cover.style.fillOpacity = v));
    write("ring.translate", `${box.left}px ${box.top}px`, (v) => (parts.ring.style.translate = v));
    write("ring.width", `${box.width}px`, (v) => (parts.ring.style.width = v));
    write("ring.height", `${box.height}px`, (v) => (parts.ring.style.height = v));
    write("ring.opacity", String(lit.x), (v) => (parts.ring.style.opacity = v));

    // Bubble: takes the size of its new text on the way.
    const goal = place?.bubble ?? {
      top: (viewport.height - size.height) / 2,
      left: (viewport.width - size.width) / 2,
    };
    to(bubble.top, goal.top);
    to(bubble.left, goal.left);
    to(bubble.height, size.height);
    write(
      "bubble.translate",
      `${bubble.left.x}px ${bubble.top.x}px`,
      (v) => (parts.bubble.style.translate = v),
    );
    write("bubble.height", `${bubble.height.x}px`, (v) => (parts.bubble.style.height = v));

    // The arrow points at the highlight all the way. To change sides it draws in and comes out again.
    if (place && tip.x < 0.05) side = place.arrow.side;
    to(tip, place && target && place.arrow.side === side ? 1 : 0, 24);
    const along =
      side === "left"
        ? clamp(box.top + box.height / 2 - bubble.top.x, ARROW_INSET, bubble.height.x - ARROW_INSET)
        : clamp(box.left + box.width / 2 - bubble.left.x, ARROW_INSET, size.width - ARROW_INSET);
    const [x, y] = side === "left" ? [0, along] : side === "top" ? [along, 0] : [along, bubble.height.x - 1];
    write("arrow.side", side, (v) => (parts.arrow.dataset.side = v));
    write(
      "arrow.transform",
      `translate(${x - 11}px, ${y - 11}px) rotate(45deg) scale(${tip.x})`,
      (v) => (parts.arrow.style.transform = v),
    );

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
    write(
      "pointer.translate",
      `${pointer.x.x}px ${pointer.y.x}px`,
      (v) => (parts.pointer.style.translate = v),
    );
    write("pointer.opacity", String(pointer.shown.x), (v) => (parts.pointer.style.opacity = v));
  };
}
