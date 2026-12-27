import { MARK, type Point, type Rect } from "@/lib/opening/plan";

export interface Colors {
  ink: string;
  accent: string;
  surface: string;
}

/** Mouse pointer with its tip at 0 0. */
export const CURSOR_PATH = "M0 0L0 14.6L3.9 11L6.5 16.8L9.2 15.6L6.6 9.9L11.8 9.6Z";
let arrow: Path2D | null = null;

/** Mouse pointer whose tip is at the given point, with an optional name tag. */
export function drawCursor(
  ctx: CanvasRenderingContext2D,
  { x, y }: Point,
  {
    fill,
    edge,
    scale,
    alpha,
    label,
  }: { fill: string; edge: string; scale: number; alpha: number; label?: string | null },
) {
  if (alpha <= 0) return;
  arrow ??= new Path2D(CURSOR_PATH);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = edge;
  ctx.stroke(arrow);
  ctx.fillStyle = fill;
  ctx.fill(arrow);
  if (label) {
    ctx.font = `500 10.5px ${getComputedStyle(document.body).fontFamily}`;
    const width = ctx.measureText(label).width + 13;
    ctx.beginPath();
    ctx.roundRect(11, 14, width, 18, 9);
    ctx.fill();
    ctx.fillStyle = edge;
    ctx.textBaseline = "middle";
    ctx.fillText(label, 17.5, 23.5);
  }
  ctx.restore();
}

export function drawMark(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  { left, right, alpha }: { left: string; right: string; alpha: number },
) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(r.x, r.y);
  ctx.scale(r.width / 99.8, r.height / 100);
  for (const { accent, points } of MARK) {
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fillStyle = accent ? right : left;
    ctx.fill();
  }
  ctx.restore();
}

/** Frame around a part while it is being built, as in a design tool. */
export function drawSelection(ctx: CanvasRenderingContext2D, r: Rect, colors: Colors, alpha: number) {
  if (alpha <= 0 || r.width < 2 || r.height < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 1.25;
  ctx.strokeRect(r.x, r.y, r.width, r.height);
  ctx.fillStyle = colors.surface;
  for (const x of [r.x, r.x + r.width]) {
    for (const y of [r.y, r.y + r.height]) {
      ctx.fillRect(x - 3, y - 3, 6, 6);
      ctx.strokeRect(x - 3, y - 3, 6, 6);
    }
  }
  ctx.restore();
}
