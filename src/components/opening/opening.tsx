"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { reducedMotion } from "@/components/animated-value";
import {
  clamp01,
  cursorPosition,
  easeInOut,
  easeOut,
  easeSettle,
  GATHER_MS,
  markPoints,
  planOpening,
  POP_MS,
  progress,
  swarmPosition,
  type Piece,
  type PieceKind,
  type Plan,
  type Rect,
} from "@/lib/opening/plan";
import { holdScroll } from "@/lib/hold-scroll";
import { firstOpening } from "@/lib/opening/session";
import { drawCursor, drawMark, drawSelection, type Colors } from "./draw";

/** The dashboard streams in. If it takes longer than this, the opening starts with what is there. */
const WAIT_MS = 2500;
/** A stutter slows the opening down instead of skipping part of it. */
const MAX_FRAME_MS = 40;
/** The finished logo stands alone for a moment before it bursts. */
const HOLD_MS = 440;
const LOGO_MS = 760;
const LIGHT_MS = 900;

const PIECE_FRAMES: Record<PieceKind, (from: { x: number; y: number }) => Keyframe[]> = {
  paint: () => [{ clipPath: "inset(0 100% 100% 0)" }, { clipPath: "inset(0 0 0 0)" }],
  wipe: () => [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
  drag: ({ x, y }) => [
    { transform: `translate(${x}px, ${y}px) rotate(${x > 0 ? 7 : -7}deg)` },
    { transform: "none" },
  ],
};
const EASE: Record<PieceKind, (t: number) => number> = {
  paint: easeInOut,
  wipe: easeInOut,
  drag: easeSettle,
};

const toRect = (el: Element): Rect => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return { x, y, width, height };
};
const onScreen = (r: Rect) =>
  r.width > 0 &&
  r.height > 0 &&
  r.y < window.innerHeight - 8 &&
  r.y + r.height > 0 &&
  r.x < window.innerWidth;

/** An animation that only moves when told to: everything follows the one clock of the opening. */
function still(el: Element, frames: Keyframe[]): Animation {
  const a = el.animate(frames, { duration: 1000, fill: "both" });
  a.pause();
  return a;
}

interface Stage {
  plan: Plan;
  pieces: (Piece & {
    el: Element;
    anim: Animation;
    parts: Rect[];
    partAnims: Animation[];
    charts: Animation[];
  })[];
  /** Where the mark flies to: its place in the sidebar or header. */
  logo: Rect | null;
  animations: Animation[];
}

/**
 * Opening of the portal: cursors form the logo, burst apart and build the real page, whose
 * parts carry `data-intro`. They are only covered and moved by paused animations, never
 * changed, so ending early at any moment leaves the normal page behind.
 */
export function Opening({ onDone }: { onDone: () => void }) {
  const cover = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  // Before the first paint, so the page neither shows up early nor under a cover it does not need.
  const first = useRef<boolean | null>(null);
  useLayoutEffect(() => {
    first.current ??= firstOpening() && !reducedMotion();
    if (!first.current) return done.current();
    cover.current!.style.display = "block";
    const el = canvas.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return done.current();

    const root = document.documentElement;
    const release = holdScroll(cover.current!);
    // Parts waiting beside the screen would otherwise widen the page on phones. Set on the
    // frame of the portal, not on <body>, where it would lock scrolling.
    const frameEl = document.getElementById("inhalt")?.parentElement;
    if (frameEl) frameEl.style.overflow = "clip";
    window.scrollTo(0, 0);
    cover.current!.style.animation = "none"; // running, so the safety net in globals.css is not needed

    const windowWidth = window.innerWidth;
    const view = { width: root.clientWidth, height: window.innerHeight };
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    el.width = view.width * ratio;
    el.height = view.height * ratio;
    el.style.width = `${view.width}px`; // also when a scrollbar appears later
    const css = getComputedStyle(root);
    const colors: Colors = {
      ink: css.getPropertyValue("--ink"),
      accent: css.getPropertyValue("--accent"),
      surface: css.getPropertyValue("--surface"),
    };

    const size = Math.min(190, view.width * 0.4);
    const mark: Rect = {
      x: (view.width - size) / 2,
      y: (view.height - size) / 2,
      width: size,
      height: size,
    };
    const homes = markPoints().map((p) => ({
      x: mark.x + (p.x / 100) * size,
      y: mark.y + (p.y / 100) * size,
      accent: p.accent,
    }));

    let stage: Stage | null = null;
    let clock = 0;
    let burst = Infinity;
    let last = 0;
    let frame = 0;

    const loading = () =>
      [...document.querySelectorAll("#inhalt .skeleton")].some((s) => onScreen(toRect(s))) ||
      !document.querySelector("#inhalt [data-intro]");

    const finish = () => done.current();

    const draw = (now: number) => {
      const delta = last ? Math.min(MAX_FRAME_MS, now - last) : 0;
      last = now;
      clock += delta;
      if (!stage && clock >= GATHER_MS + HOLD_MS && (!loading() || clock > GATHER_MS + WAIT_MS)) {
        stage = setStage(homes, view);
        burst = clock;
        cover.current!.style.background = "transparent";
        delete root.dataset.opening;
      }
      const t = clock - burst;
      if (stage && t >= stage.plan.end) return finish();
      frame = requestAnimationFrame(draw);

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, view.width, view.height);
      if (!stage) return drawSwarm();
      move(stage, t);
      drawScene(stage, t);
    };

    const drawSwarm = () => {
      const solid = easeInOut(progress(clock, { start: GATHER_MS - 280, end: GATHER_MS - 60 }));
      const swarm = 1 - easeInOut(progress(clock, { start: GATHER_MS - 200, end: GATHER_MS }));
      const breath = 1 + Math.sin(clock / 260) * 0.012 * solid;
      ctx.fillStyle = DARK;
      ctx.fillRect(0, 0, view.width, view.height);
      drawGlow(ctx, view, 0.35 + solid * 0.65);
      homes.forEach((home, i) => {
        const p = swarmPosition(home, i, clock, view);
        drawCursor(ctx, p, {
          fill: home.accent ? colors.accent : LIGHT,
          edge: DARK,
          scale: 0.9,
          alpha: swarm,
        });
      });
      drawMark(ctx, grow(mark, breath), { left: LIGHT, right: colors.accent, alpha: solid });
    };

    const drawScene = ({ plan, pieces, logo }: Stage, t: number) => {
      // Light goes on: the dark opens in a circle from the logo outwards.
      const light = easeInOut(clamp01(t / LIGHT_MS));
      const radius = Math.hypot(view.width, view.height) * 0.52 * light;
      const ink = (p: { x: number; y: number }) =>
        light === 1 || Math.hypot(p.x - view.width / 2, p.y - view.height / 2) < radius ? colors.ink : LIGHT;
      if (light < 1) {
        const [cx, cy] = [view.width / 2, view.height / 2];
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, view.width, view.height);
        ctx.arc(cx, cy, radius, 0, Math.PI * 2, true);
        ctx.fillStyle = DARK;
        ctx.fill();
        ctx.globalCompositeOperation = "source-atop"; // the glow fades on the dark part only
        drawGlow(ctx, view, 1 - clamp01(light * 4));
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = colors.accent;
        ctx.globalAlpha = 1 - light;
        ctx.lineWidth = 2 + 10 * (1 - light);
        ctx.stroke();
        ctx.restore();
      }

      pieces.forEach((piece, i) => {
        const { start, end } = plan.pieces[i]!;
        if (piece.kind === "wipe" || t < start || t > end + 380) return;
        const p = EASE[piece.kind](progress(t, { start, end }));
        const { x, y, width, height } = piece.rect;
        const from = plan.pieces[i]!.from;
        const box =
          piece.kind === "paint"
            ? { x, y, width: width * p, height: height * p }
            : { x: x + from.x * (1 - p), y: y + from.y * (1 - p), width, height };
        drawSelection(ctx, box, colors, 1 - progress(t, { start: end + 80, end: end + 380 }));
      });

      for (const c of plan.cursors) {
        if (t >= c.gone) continue;
        const at = cursorPosition(c, t);
        for (const click of c.clicks) {
          const p = (t - click) / 420;
          if (p <= 0 || p >= 1) continue;
          ctx.save();
          ctx.globalAlpha = (1 - p) * 0.55;
          ctx.strokeStyle = colors.accent;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(at.x, at.y, 4 + easeOut(p) * 20, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        const pressed = c.clicks.some((k) => t > k - 90 && t < k + 90);
        drawCursor(ctx, at, {
          // Comes out of the logo, never lies on top of it.
          alpha: clamp01((Math.hypot(at.x - c.home.x, at.y - c.home.y) - size * 0.2) / (size * 0.35)),
          fill: c.accent ? colors.accent : ink(at),
          edge: ink(at) === colors.ink ? colors.surface : DARK,
          scale: (c.label ? 1.2 : 1) * (pressed ? 0.8 : 1),
          label: t > 200 && t < plan.gather ? c.label : null,
        });
      }

      if (t < LOGO_MS) {
        const p = easeInOut(clamp01(t / LOGO_MS));
        const at = logo ? between(mark, logo, p) : grow(mark, 1 + p * 0.4);
        drawMark(ctx, at, {
          left: ink({ x: at.x + at.width / 2, y: at.y + at.height / 2 }),
          right: colors.accent,
          alpha: logo ? 1 : 1 - p,
        });
      }

      // The cursors meet in the middle, where the tour opens.
      const p = progress(t, { start: plan.end - 260, end: plan.end });
      if (p > 0) {
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = colors.accent;
        ctx.lineWidth = 3 * (1 - p) + 0.5;
        ctx.beginPath();
        ctx.arc(view.width / 2, view.height / 2, 8 + easeOut(p) * 150, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    };

    // Turning the phone moves everything: end the show instead of building in the wrong places.
    const onResize = () => {
      if (window.innerWidth !== windowWidth) finish();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKey);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
      stage?.animations.forEach((a) => a.cancel());
      stage?.pieces.forEach((p) => p.charts.forEach((a) => a.play()));
      release();
      if (frameEl) frameEl.style.overflow = "";
    };
  }, []);

  return (
    <div ref={cover} data-opening-cover className="opening fixed inset-0 z-60 motion-reduce:hidden">
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
      <button
        type="button"
        aria-label="Animation überspringen"
        onClick={() => done.current()}
        className="bg-panel/85 absolute bottom-[calc(6.5rem+env(safe-area-inset-bottom))] left-1/2 h-10 -translate-x-1/2 rounded-full px-4 text-[13px] font-medium text-white/80 ring-1 ring-white/10 hover:text-white lg:bottom-6"
      >
        Überspringen
      </button>
    </div>
  );
}

const DARK = "#0e0d0c"; // same as .opening in globals.css and the page of /demo
const LIGHT = "#f4f2ef";

/** Finds the parts of the page, hides them and plans who builds them. */
function setStage(homes: Parameters<typeof planOpening>[1], view: { width: number; height: number }): Stage {
  const animations: Animation[] = [];
  const keep = (a: Animation) => {
    animations.push(a);
    return a;
  };
  const found = [...document.querySelectorAll<HTMLElement>("[data-intro]")].flatMap((el) => {
    const rect = toRect(el);
    if (rect.width === 0) return [];
    if (!onScreen(rect)) {
      keep(still(el, [{ opacity: 0 }, { opacity: 1 }]));
      return [];
    }
    const rows = [...el.querySelectorAll("li")].filter((li) => onScreen(toRect(li)));
    return [{ el, rect, rows, kind: el.dataset.intro as PieceKind, parts: rows.map(toRect) }];
  });
  const plan = planOpening(found, homes, view);
  const pieces = found.map(({ rows, ...piece }, i) => {
    // Charts draw themselves once their card is there, not under the cover.
    const charts = piece.el.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation);
    for (const a of charts) {
      a.pause();
      a.currentTime = 0;
    }
    const partAnims = rows.map((li) =>
      keep(
        still(li, [
          { opacity: 0, transform: "scale(0.9)" },
          { opacity: 1, transform: "none" },
        ]),
      ),
    );
    const anim = keep(still(piece.el, PIECE_FRAMES[piece.kind](plan.pieces[i]!.from)));
    return { ...piece, anim, partAnims, charts };
  });
  const mark = [...document.querySelectorAll("[data-intro-logo] svg:first-child")]
    .map((svg) => ({ svg, rect: toRect(svg) }))
    .find(({ rect }) => rect.width > 0);
  document.querySelectorAll("[data-intro-logo]").forEach((el) => {
    keep(still(el, [{ opacity: 0 }, { opacity: 1 }])).id = "logo";
  });
  return { plan, pieces, logo: mark?.rect ?? null, animations };
}

/** Puts the parts of the page where they belong at this moment. */
function move({ plan, pieces, animations }: Stage, t: number) {
  pieces.forEach((piece, i) => {
    const { parts, ...span } = plan.pieces[i]!;
    piece.anim.currentTime = EASE[piece.kind](progress(t, span)) * 1000;
    piece.partAnims.forEach((a, k) => {
      a.currentTime = easeOut(clamp01((t - parts[k]!) / POP_MS)) * 1000;
    });
    if (t >= span.end - 200) piece.charts.splice(0).forEach((a) => a.play());
  });
  for (const a of animations) if (a.id === "logo") a.currentTime = t >= LOGO_MS ? 1000 : 0;
}

const between = (a: Rect, b: Rect, p: number): Rect => ({
  x: a.x + (b.x - a.x) * p,
  y: a.y + (b.y - a.y) * p,
  width: a.width + (b.width - a.width) * p,
  height: a.height + (b.height - a.height) * p,
});
const grow = (r: Rect, f: number): Rect => ({
  x: r.x - (r.width * (f - 1)) / 2,
  y: r.y - (r.height * (f - 1)) / 2,
  width: r.width * f,
  height: r.height * f,
});

function drawGlow(ctx: CanvasRenderingContext2D, view: { width: number; height: number }, alpha: number) {
  const [cx, cy] = [view.width / 2, view.height / 2];
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(420, view.width * 0.75));
  glow.addColorStop(0, `rgb(230 0 126 / ${0.2 * alpha})`);
  glow.addColorStop(1, "rgb(230 0 126 / 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, view.width, view.height);
}
