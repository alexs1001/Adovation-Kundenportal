/**
 * Step-level funnel from the rows of page_funnel_steps(). Pure, no I/O.
 * One row = one step for one segment (source/device/variant); rows are additive.
 */
import { dimensionLabel, type Dimension } from "./performance";

export interface StepRow {
  step: string;
  kind: "page" | "form_submit" | "booking";
  source: string | null;
  device: string;
  variant: string | null;
  visits: number;
  ended: number;
  positionSum: number;
  timeSum: number;
  timeCount: number;
}

export interface FunnelStep {
  key: string;
  label: string;
  kind: StepRow["kind"];
  /** Visits that reached the step. */
  visits: number;
  /** Share of all visits of the funnel that reached the step, 0..1. */
  ofStart: number;
  /** Visits that left after this step. */
  ended: number;
  /** ended / visits; null for the final goal step (leaving there is success). */
  dropOff: number | null;
  /** Average seconds until the next step, null without data. */
  avgSeconds: number | null;
  /** The step where the largest share of visitors leaves. */
  bottleneck: boolean;
}

/** Steps reached by fewer visits than this share are left out (typos, test pages). */
export const MIN_STEP_SHARE = 0.01;
export const MAX_STEPS = 30;
/** A step needs this many visits before it can be named the bottleneck. */
export const MIN_BOTTLENECK_VISITS = 10;

const stepKey = (r: Pick<StepRow, "kind" | "step">) => `${r.kind}:${r.step}`;

/**
 * Orders the steps by their average position within a visit and computes
 * reach, drop-off and time per step. `totalVisits` is the number of visits
 * (all segments), so shares refer to everyone who entered the funnel.
 */
export function funnelSteps(rows: readonly StepRow[], totalVisits: number): FunnelStep[] {
  const groups = new Map<
    string,
    { row: StepRow; visits: number; ended: number; pos: number; t: number; tn: number }
  >();
  for (const r of rows) {
    const k = stepKey(r);
    const g = groups.get(k) ?? { row: r, visits: 0, ended: 0, pos: 0, t: 0, tn: 0 };
    g.visits += r.visits;
    g.ended += r.ended;
    g.pos += r.positionSum;
    g.t += r.timeSum;
    g.tn += r.timeCount;
    groups.set(k, g);
  }
  const min = Math.max(1, totalVisits * MIN_STEP_SHARE);
  const kept = [...groups.entries()]
    .filter(([, g]) => g.visits >= min)
    .sort(([, a], [, b]) => a.pos / a.visits - b.pos / b.visits || b.visits - a.visits)
    .slice(0, MAX_STEPS);

  const steps: FunnelStep[] = kept.map(([key, g], i) => {
    const final = i === kept.length - 1 || g.row.kind === "booking";
    return {
      key,
      label: g.row.step,
      kind: g.row.kind,
      visits: g.visits,
      ofStart: totalVisits > 0 ? g.visits / totalVisits : 0,
      ended: g.ended,
      dropOff: final ? null : g.visits > 0 ? g.ended / g.visits : null,
      avgSeconds: g.tn > 0 ? g.t / g.tn : null,
      bottleneck: false,
    };
  });

  // The first step's drop-off is the landing page bounce, shown on its own;
  // the bottleneck is the worst step after it.
  let worst: FunnelStep | null = null;
  for (const s of steps.slice(1)) {
    if (s.dropOff === null || s.visits < MIN_BOTTLENECK_VISITS || s.ended === 0) continue;
    if (!worst || s.dropOff > worst.dropOff!) worst = s;
  }
  if (worst) worst.bottleneck = true;
  return steps;
}

/** Visits in the step rows: every visit has exactly one last step. */
export const visitCount = (rows: readonly StepRow[]) => rows.reduce((n, r) => n + r.ended, 0);

export interface SegmentFunnel {
  key: string;
  label: string;
  visits: number;
  /** Share of the segment's visits that reached each step, by step key. */
  reach: Map<string, number>;
}

/**
 * The funnel per value of one dimension (biggest segments first), to compare
 * e.g. phones with computers step by step.
 */
export function segmentFunnels(rows: readonly StepRow[], dimension: Dimension, limit = 4): SegmentFunnel[] {
  const bySegment = new Map<string, StepRow[]>();
  for (const r of rows) {
    const k = r[dimension] ?? "";
    bySegment.set(k, [...(bySegment.get(k) ?? []), r]);
  }
  return [...bySegment.entries()]
    .map(([key, segRows]) => {
      const visits = visitCount(segRows);
      const reach = new Map<string, number>();
      for (const r of segRows) reach.set(stepKey(r), (reach.get(stepKey(r)) ?? 0) + r.visits);
      for (const [k, v] of reach) reach.set(k, visits > 0 ? v / visits : 0);
      return { key, label: dimensionLabel(dimension, key || null), visits, reach };
    })
    .sort((a, b) => b.visits - a.visits || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/** "0:42" or "3:05" for seconds; "–" without value. */
export function formatSeconds(seconds: number | null): string {
  if (seconds === null) return "–";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
