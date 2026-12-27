/** Geometry of the line charts. Pure, so it can be tested without a browser. */

/** Round axis maximum, so the grid lines sit on clean numbers. */
export function niceMax(max: number): number {
  if (max <= 2) return 2;
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) {
    const candidate = Math.round(m * step);
    if (candidate >= max && candidate % 2 === 0) return candidate;
  }
  return 10 * step;
}

/** Same curve with another number of points, so a chart can move from one range to the next. */
export function resample(values: readonly number[], length: number): number[] {
  if (values.length === 0) return Array.from({ length }, () => 0);
  if (values.length === length) return [...values];
  return Array.from({ length }, (_, i) => {
    const at = length > 1 ? (i / (length - 1)) * (values.length - 1) : 0;
    const left = Math.floor(at);
    const right = Math.min(values.length - 1, left + 1);
    return values[left]! + (values[right]! - values[left]!) * (at - left);
  });
}

/**
 * SVG path through the points with soft bends. Monotone cubic interpolation: the
 * curve never rises above or falls below the values it connects, so it shows no
 * peak that is not in the data.
 */
export function smoothPath(points: readonly (readonly [number, number])[]): string {
  const n = points.length;
  if (n === 0) return "";
  const f = (v: number) => Math.round(v * 100) / 100;
  if (n === 1) return `M${f(points[0]![0])},${f(points[0]![1])}`;
  const slope = Array.from({ length: n - 1 }, (_, i) => {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    return (y1 - y0) / (x1 - x0);
  });
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0]!;
    if (i === n - 1) return slope[n - 2]!;
    const a = slope[i - 1]!;
    const b = slope[i]!;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  let d = `M${f(points[0]![0])},${f(points[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const third = (x1 - x0) / 3;
    d += ` C${f(x0 + third)},${f(y0 + tangent[i]! * third)} ${f(x1 - third)},${f(y1 - tangent[i + 1]! * third)} ${f(x1)},${f(y1)}`;
  }
  return d;
}

/** Values up to the first gap; what follows has not happened yet. */
export function known(values: readonly (number | null)[]): number[] {
  const end = values.indexOf(null);
  return (end === -1 ? values : values.slice(0, end)) as number[];
}
