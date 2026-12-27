export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface Placement {
  /** Highlighted area; tall targets are cut so the bubble fits next to them. */
  hole: Box;
  bubble: { top: number; left: number };
  /** Side of the bubble the arrow sits on, and its center along that side. */
  arrow: { side: "top" | "bottom" | "left"; offset: number };
}

/** Space around the highlighted part, between it and the bubble, and to the screen edge. */
const PADDING = 6;
const GAP = 16;
const MARGIN = 12;
/** A highlight cut lower than this no longer shows what is meant. */
const MIN_CUT = 48;
/** The arrow keeps this distance from the bubble's rounded corners. */
const ARROW_INSET = 26;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

/** Puts the bubble beside narrow targets on the left (sidebar), otherwise below or above. */
export function placeBubble(
  target: Box,
  bubble: { width: number; height: number },
  viewport: { width: number; height: number },
): Placement {
  // The highlight never leaves the screen, so its frame stays visible.
  const top = clamp(target.top - PADDING, 4, viewport.height - 4);
  const left = clamp(target.left - PADDING, 4, viewport.width - 4);
  const bottom = clamp(target.top + target.height + PADDING, top, viewport.height - 4);
  const right = clamp(target.left + target.width + PADDING, left, viewport.width - 4);
  const hole = { top, left, width: right - left, height: bottom - top };
  const middle = top + hole.height / 2;
  const center = left + hole.width / 2;

  const sidebar = left < 40 && hole.width < viewport.width * 0.35;
  if (sidebar && right + GAP + bubble.width + MARGIN <= viewport.width) {
    const y = clamp(middle - bubble.height / 2, MARGIN, viewport.height - bubble.height - MARGIN);
    return {
      hole,
      bubble: { top: y, left: right + GAP },
      arrow: { side: "left", offset: clamp(middle - y, ARROW_INSET, bubble.height - ARROW_INSET) },
    };
  }

  const x = clamp(center - bubble.width / 2, MARGIN, viewport.width - bubble.width - MARGIN);
  const offset = clamp(center - x, ARROW_INSET, bubble.width - ARROW_INSET);
  const lowest = viewport.height - bubble.height - MARGIN;

  if (bottom + GAP > lowest && top - GAP - bubble.height >= MARGIN) {
    return {
      hole,
      bubble: { top: top - GAP - bubble.height, left: x },
      arrow: { side: "bottom", offset },
    };
  }
  const y = Math.max(MARGIN, Math.min(bottom + GAP, lowest));
  const cut = clamp(y - GAP - top, 0, hole.height);
  // Low screen, and the page is too short to scroll: cover the beginning if more is left that way.
  const covered = Math.max(top, MARGIN + bubble.height + GAP);
  if (cut < Math.min(MIN_CUT, hole.height) && bottom - covered > cut) {
    return {
      hole: { ...hole, top: covered, height: bottom - covered },
      bubble: { top: MARGIN, left: x },
      arrow: { side: "bottom", offset },
    };
  }
  return {
    hole: { ...hole, height: cut },
    bubble: { top: y, left: x },
    arrow: { side: "top", offset },
  };
}

/**
 * How far to scroll so that target and bubble fit on the screen, 0 if they already do.
 * `safeTop` is the space a sticky header takes.
 */
export function scrollNeeded(
  target: Box,
  bubbleHeight: number,
  viewportHeight: number,
  safeTop: number,
): number {
  const distance = Math.round(target.top - PADDING - safeTop);
  if (distance < 0) return distance;
  // Tall targets only need to show their beginning.
  const visible = Math.min(target.height, viewportHeight * 0.45) + PADDING;
  const room = bubbleHeight + GAP + MARGIN;
  const fitsBelow = target.top + visible + room <= viewportHeight;
  const fitsAbove = target.top - PADDING >= room && target.top + target.height + PADDING <= viewportHeight;
  return fitsBelow || fitsAbove ? 0 : distance;
}
