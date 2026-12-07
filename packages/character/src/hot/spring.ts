/**
 * Critically damped spring, solved exactly (SPEC-021 design §6: no Euler step, so the damping ratio stays 1 at
 * any dt). State is two slots in a buffer: position at `i`, velocity at `i + 1`. A spring that would cross its
 * target stops on it, so no motion ever overshoots (SPEC-021 P5), even when a target moves mid-flight.
 */
import type { Buf } from './compose-pose';

/** ωt at which a critically damped step from rest is within 1% of its target. */
export const SETTLE_99 = 6.64;

/** Angular frequency that settles within 1% in `settleMs`. */
export function omegaFor(settleMs: number): number {
  'worklet';
  return SETTLE_99 / (settleMs / 1000);
}

/**
 * Advance one spring by `dt` seconds toward `target`.
 * x(t) = target + (Δ + (v + ωΔ)t)e^(−ωt); v(t) = (v − ω(v + ωΔ)t)e^(−ωt), Δ = x − target.
 * @complexity time O(1) space O(1)
 */
export function springStep(s: Buf, i: number, target: number, omega: number, dt: number): void {
  'worklet';
  const delta = s[i]! - target;
  const v = s[i + 1]!;
  const k = v + omega * delta;
  const e = Math.exp(-omega * dt);
  const nextDelta = (delta + k * dt) * e;
  const nextV = (v - omega * k * dt) * e;
  if (delta !== 0 && Math.sign(nextDelta) === -Math.sign(delta)) {
    s[i] = target;
    s[i + 1] = 0;
    return;
  }
  s[i] = target + nextDelta;
  s[i + 1] = nextV;
}
