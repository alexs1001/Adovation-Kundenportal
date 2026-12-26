/**
 * Choreography of the opening of the portal: a swarm of cursors gathers to the logo, bursts
 * apart and puts the start page together piece by piece. Only numbers here, all of them a
 * function of time, so every moment can be computed and tested without a browser.
 * The drawing is in src/components/opening.
 */
export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point {
  width: number;
  height: number;
}

/** paint: drawn open from corner to corner. wipe: written from left to right. drag: carried in from outside. */
export type PieceKind = "paint" | "wipe" | "drag";
export interface Piece {
  rect: Rect;
  kind: PieceKind;
  /** Rows and tiles inside, each set by a click of its own once the piece is there. */
  parts: Rect[];
}

/** One way of a cursor. Between two ways it rests where it arrived. */
export interface Way {
  start: number;
  end: number;
  to: Point;
  /** How far the way swings out to the side, as a share of its length. */
  bend: number;
  ease: (t: number) => number;
}
export interface Cursor {
  home: Point;
  ways: Way[];
  clicks: number[];
  label: string | null;
  accent: boolean;
  /** When it has left the picture. */
  gone: number;
}
export interface Span {
  start: number;
  end: number;
}
export interface Plan {
  cursors: Cursor[];
  pieces: (Span & { from: Point; parts: number[] })[];
  /** All cursors are on their way to the middle, where the tour opens. */
  gather: number;
  end: number;
}

export const GATHER_MS = 1500;
const GATHER_OUT_MS = 620;
export const POP_MS = 320;

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const progress = (t: number, { start, end }: Span) => clamp01((t - start) / (end - start));
export const easeOut = (t: number) => 1 - (1 - t) ** 4;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
/** Goes slightly too far and settles, like something dropped into place. */
export const easeSettle = (t: number) => 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Small seeded generator: the opening looks the same every time. */
export function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** The two halves of the logo mark (see components/logo.tsx), in its viewBox of 99.8 x 100. */
export const MARK: { accent: boolean; points: [number, number][] }[] = [
  {
    accent: false,
    points: [
      [0, 34],
      [21, 34],
      [40.8, 100],
      [19.8, 100],
    ],
  },
  {
    accent: true,
    points: [
      [29, 34],
      [50, 34],
      [59.3, 65],
      [78.8, 0],
      [99.8, 0],
      [69.8, 100],
      [48.8, 100],
    ],
  },
];

function inside(x: number, y: number, polygon: [number, number][]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Places of the cursors that form the mark, still in its viewBox. */
export function markPoints(spacing = 8.2): (Point & { accent: boolean })[] {
  const points = [];
  for (let row = 0, y = spacing / 2; y < 100; y += spacing, row++) {
    for (let x = row % 2 ? spacing / 2 : 0; x < 100; x += spacing) {
      const half = MARK.find((m) => inside(x, y, m.points));
      if (half) points.push({ x, y, accent: half.accent });
    }
  }
  return points;
}

/** Way of a cursor into the mark: spirals in from beyond the edge of the screen. */
export function swarmPosition(target: Point, i: number, t: number, view: { width: number; height: number }) {
  const rnd = random(i + 1);
  const angle = rnd() * Math.PI * 2;
  const radius = Math.hypot(view.width, view.height) * (0.5 + rnd() * 0.25);
  const start = rnd() * 380;
  const p = easeInOut(progress(t, { start, end: start + GATHER_MS - 480 }));
  const turn = angle + p * (1.5 + rnd() * 0.7);
  const center = { x: view.width / 2, y: view.height / 2 };
  return {
    x: mix(center.x + Math.cos(turn) * radius * (1 - p), target.x, p),
    y: mix(center.y + Math.sin(turn) * radius * (1 - p), target.y, p),
  };
}

/** Where a cursor is, `t` milliseconds after the burst. */
export function cursorPosition(c: Cursor, t: number): Point {
  let from = c.home;
  for (const way of c.ways) {
    if (t < way.start) break;
    if (t < way.end) {
      const p = way.ease(progress(t, way));
      const [dx, dy] = [way.to.x - from.x, way.to.y - from.y];
      const swing = Math.sin(clamp01(p) * Math.PI) * way.bend;
      return { x: from.x + dx * p - dy * swing, y: from.y + dy * p + dx * swing };
    }
    from = way.to;
  }
  return from;
}

const LABELS = [
  "Leads",
  "Kampagnen",
  "Termine",
  "Website",
  "Aufträge",
  "Auswertung",
  "Anrufe",
  "Nachrichten",
];

/** Start of a dragged piece relative to its place: just outside the nearest edge. */
function outside(r: Rect, view: { width: number; height: number }): Point {
  const [cx, cy] = [r.x + r.width / 2, r.y + r.height / 2];
  const ways: Point[] = [
    { x: 0, y: view.height - r.y + 30 },
    { x: view.width - r.x + 30, y: (cy - view.height / 2) * 0.4 },
    { x: -(r.x + r.width + 30), y: (cy - view.height / 2) * 0.4 },
  ];
  const room = [view.height - cy, view.width - cx, cx];
  return ways[room.indexOf(Math.min(...room))]!;
}

/**
 * Who builds what and when. `homes` are the places in the logo the cursors start from.
 * Builders take the pieces in turns, helpers click the rows into place, the rest flies off.
 */
export function planOpening(
  pieces: Piece[],
  homes: (Point & { accent: boolean })[],
  view: { width: number; height: number },
): Plan {
  const rnd = random(7);
  const wide = view.width >= 768;
  const order = homes.map((_, i) => i).sort((a, b) => random(a + 50)() - random(b + 50)());
  const cursors: Cursor[] = homes.map((home) => ({
    home,
    ways: [],
    clicks: [],
    label: null,
    accent: home.accent,
    gone: Infinity,
  }));
  const take = (n: number) => order.splice(0, n).map((i) => cursors[i]!);
  const builders = take(Math.min(pieces.length, wide ? 9 : 5));
  const helpers = take(wide ? 9 : 5);
  builders.forEach((b, i) => (b.label = LABELS[i % LABELS.length]!));

  const go = (c: Cursor, start: number, duration: number, to: Point, ease = easeInOut, bend = 0) => {
    c.ways.push({ start, end: start + duration, to, ease, bend });
    return start + duration;
  };
  const swing = () => (rnd() - 0.5) * 0.5;
  const freeAt = new Map<Cursor, number>();
  const parts: { rect: Rect; piece: number; part: number; ready: number }[] = [];

  const plans = pieces.map((piece, i) => {
    const { rect: r, kind } = piece;
    const c = builders[i % builders.length]!;
    const begin = freeAt.get(c) ?? 120 + i * 95;
    let from = { x: 0, y: 0 };
    let start: number;
    let end: number;
    if (kind === "drag") {
      from = outside(r, view);
      const grip = { x: r.x + r.width * 0.62, y: r.y + Math.min(r.height * 0.7, r.height - 12) };
      start = go(c, begin, 420, { x: grip.x + from.x, y: grip.y + from.y }, easeInOut, swing());
      end = go(c, start, 760, grip, easeSettle);
    } else if (kind === "wipe") {
      const y = r.y + r.height * 0.55;
      start = go(c, begin, 440, { x: r.x, y }, easeInOut, swing());
      end = go(c, start, 620, { x: r.x + r.width, y });
    } else {
      start = go(c, begin, 440, { x: r.x, y: r.y }, easeInOut, swing());
      end = go(c, start, 640, { x: r.x + r.width, y: r.y + r.height });
    }
    c.clicks.push(end);
    freeAt.set(c, end + 90);
    piece.parts.forEach((rect, part) => parts.push({ rect, piece: i, part, ready: end - 180 + part * 60 }));
    return { start, end, from, parts: piece.parts.map(() => 0) };
  });

  // Helpers spread out first, then whoever is free first takes the next row.
  for (const c of helpers) {
    const spot = { x: view.width * (0.1 + rnd() * 0.8), y: view.height * (0.15 + rnd() * 0.7) };
    freeAt.set(c, go(c, rnd() * 160, 700 + rnd() * 300, spot, easeOut, swing()));
  }
  parts.sort((a, b) => a.ready - b.ready);
  for (const { rect, piece, part, ready } of parts) {
    const c = helpers.reduce((a, b) => ((freeAt.get(b) ?? 0) < (freeAt.get(a) ?? 0) ? b : a));
    const begin = Math.max(freeAt.get(c) ?? 150, ready - 300);
    const spot = { x: rect.x + rect.width * (0.35 + rnd() * 0.5), y: rect.y + rect.height * 0.55 };
    const at = go(c, begin, 300, spot, easeInOut, swing());
    c.clicks.push(at);
    plans[piece]!.parts[part] = at;
    freeAt.set(c, at + 40);
  }

  const built = Math.max(0, ...plans.flatMap((p) => [p.end, ...p.parts]));
  const gather = built + 260;
  const center = { x: view.width / 2, y: view.height / 2 };
  for (const c of [...builders, ...helpers]) {
    const start = Math.max(gather + rnd() * 120, freeAt.get(c) ?? 0);
    c.gone = go(c, start, GATHER_OUT_MS - 120, center, easeInOut, 0.35);
  }
  for (const i of order) {
    const c = cursors[i]!;
    const away = Math.atan2(c.home.y - center.y, c.home.x - center.x) + (rnd() - 0.5) * 0.5;
    const far = Math.hypot(view.width, view.height) * 0.62;
    const to = { x: center.x + Math.cos(away) * far, y: center.y + Math.sin(away) * far };
    c.gone = go(c, rnd() * 140, 900 + rnd() * 500, to, easeOut, swing());
  }
  return { cursors, pieces: plans, gather, end: gather + GATHER_OUT_MS + 120 };
}
