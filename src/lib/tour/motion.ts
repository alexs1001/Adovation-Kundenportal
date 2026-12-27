/** A value on its way to a goal. Keeps its speed when the goal moves, so nothing ever starts over. */
export interface Spring {
  x: number;
  v: number;
}

export const spring = (x: number): Spring => ({ x, v: 0 });

/** Longest time one frame may count for: after a hitch things go on instead of jumping ahead. */
export const MAX_FRAME_S = 1 / 30;

/**
 * One frame of a critically damped spring: fast at first, soft at the end, never past the goal.
 * Computed exactly, so it looks the same at 60 and 120 frames per second. `speed` 14 takes
 * about half a second.
 */
export function follow(s: Spring, goal: number, seconds: number, speed = 14): number {
  const dt = Math.min(seconds, MAX_FRAME_S);
  const d = s.x - goal;
  const c = s.v + speed * d;
  const decay = Math.exp(-speed * dt);
  s.x = goal + (d + c * dt) * decay;
  s.v = (s.v - speed * c * dt) * decay;
  if (Math.abs(s.x - goal) < 0.05 && Math.abs(s.v) < 1) settle(s, goal);
  return s.x;
}

export function settle(s: Spring, goal: number): number {
  s.x = goal;
  s.v = 0;
  return goal;
}
