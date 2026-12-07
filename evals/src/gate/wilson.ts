/**
 * 95% Wilson score interval for k successes in n trials (SPEC-023 §15: every rate carries one).
 * n = 0 gives the uninformative interval [0, 1].
 * @complexity time O(1) space O(1)
 */
const Z = 1.959964;

export interface Interval {
  readonly low: number;
  readonly high: number;
}

export function wilson(k: number, n: number): Interval {
  if (n <= 0) return { low: 0, high: 1 };
  const p = k / n;
  const z2 = Z * Z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}
