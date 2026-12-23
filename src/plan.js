// Planned versus actual. The plan is a straight line between the two dates the user enters.
const DAY = 864e5;
const start = l => new Date(l.planStart + 'T00:00').getTime();
const finish = l => new Date(l.planFinish + 'T00:00').getTime() + DAY; // finish date is a working day
export const hasPlan = l => !!(l.planStart && l.planFinish && finish(l) > start(l));
export const planSpan = l => [start(l), finish(l)];
export const plannedAt = (l, t) => Math.max(0, Math.min(100, (t - start(l)) / (finish(l) - start(l)) * 100));

/** Points ahead (+) or behind (-) plan, judged on the day of the latest figure. */
export function variance(l, pts) {
  if (!hasPlan(l) || !pts.length) return null;
  const last = pts.at(-1);
  return Math.round(last.v - plannedAt(l, last.t));
}
/** Straight-line forecast. Needs three figures over at least two days. */
export function forecast(pts) {
  if (pts.length < 3 || pts.at(-1).t - pts[0].t < 2 * DAY || pts.at(-1).v >= 100) return null;
  const n = pts.length, mt = pts.reduce((a, p) => a + p.t, 0) / n, mv = pts.reduce((a, p) => a + p.v, 0) / n;
  const slope = pts.reduce((a, p) => a + (p.t - mt) * (p.v - mv), 0) / pts.reduce((a, p) => a + (p.t - mt) ** 2, 0);
  if (!(slope > 0)) return null;
  const last = pts.at(-1), t = last.t + (100 - last.v) / slope;
  return t - last.t > 730 * DAY ? null : t;
}
