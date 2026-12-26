import { LineChart } from "./line-chart";

export interface TrendPoint {
  /** Axis label, e.g. "3. Dez.". */
  label: string;
  value: number;
}

/** One measure over time, without comparison. */
export function TrendChart({ points, unit }: { points: TrendPoint[]; unit: string }) {
  return <LineChart labels={points.map((p) => p.label)} current={points.map((p) => p.value)} unit={unit} />;
}
