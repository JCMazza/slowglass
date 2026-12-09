/**
 * A bank of damped springs over fixed channels: every animated value on Hollis moves through one, so poses
 * blend with a little weight and settle, never with a linear tween.
 *
 * Semi-implicit Euler at a fixed 1/120 s sub-step: stable for the stiffness range used here at any frame rate.
 * @complexity step: time O(channels × sub-steps), sub-steps ≤ 12 (dt is capped at 0.1 s); space O(channels),
 *   preallocated, no allocation per frame.
 */

export interface SpringTuning {
  /** Angular frequency in rad/s: higher is quicker. */
  readonly omega: number;
  /** Damping ratio: 1 settles without overshoot, below 1 overshoots a little (more charm, more wobble). */
  readonly zeta: number;
}

/** With reduce motion on, idle movement (breath, sway, glances) plays at this share of its size (SG-RIG-310). */
export const REDUCED_MOTION = 0.35;

const SUB_STEP_S = 1 / 120;
const MAX_DT_S = 0.1;

export interface SpringBank {
  readonly value: Float32Array;
  readonly target: Float32Array;
  readonly step: (dt: number) => void;
  /** Jumps every channel to its target with no velocity (first frame, reduce motion). */
  readonly snap: () => void;
}

export function createSpringBank(tuning: readonly SpringTuning[]): SpringBank {
  const n = tuning.length;
  const value = new Float32Array(n);
  const target = new Float32Array(n);
  const velocity = new Float32Array(n);
  const k = Float32Array.from(tuning, (t) => t.omega * t.omega);
  const c = Float32Array.from(tuning, (t) => 2 * t.zeta * t.omega);
  const sub = (h: number) => {
    for (let i = 0; i < n; i += 1) {
      const x = value[i] ?? 0;
      const v = velocity[i] ?? 0;
      const a = (k[i] ?? 0) * ((target[i] ?? 0) - x) - (c[i] ?? 0) * v;
      const nv = v + a * h;
      velocity[i] = nv;
      value[i] = x + nv * h;
    }
  };
  const step = (dt: number) => {
    let left = Math.min(Math.max(dt, 0), MAX_DT_S);
    while (left > 1e-6) {
      const h = Math.min(SUB_STEP_S, left);
      sub(h);
      left -= h;
    }
  };
  const snap = () => {
    value.set(target);
    velocity.fill(0);
  };
  return { value, target, step, snap };
}
