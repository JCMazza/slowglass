/**
 * Idle motion and frame pacing maths for the 3D spike (dev only). Pure functions of time, so the same
 * numbers drive the scene and the tests. All per-frame work is O(1) with no allocation.
 */

const BREATH_PERIOD_S = 3.6;
/** Seconds between blinks, repeated in order; the short one reads as a double blink. */
const BLINK_GAPS_S = [2.8, 4.1, 0.45, 3.3, 5] as const;
const BLINK_CYCLE_S = BLINK_GAPS_S.reduce((a, b) => a + b, 0);
const BLINK_S = 0.16;
/** How long the head stays on a tap before it goes back to the idle wander. */
export const LOOK_HOLD_S = 2.5;
const MAX_YAW = 0.85;
const MAX_PITCH = 0.4;

/** Breathing phase in [-1, 1]: 1 is a full breath in. */
export function breath(t: number): number {
  return Math.sin((t * 2 * Math.PI) / BREATH_PERIOD_S);
}

/** Eye openness in [0, 1]: 1 open, 0 shut. Each gap ends with one blink of BLINK_S seconds. */
export function eyeOpenness(t: number): number {
  let rest = ((t % BLINK_CYCLE_S) + BLINK_CYCLE_S) % BLINK_CYCLE_S;
  for (const gap of BLINK_GAPS_S) {
    if (rest < gap) {
      const intoBlink = rest - (gap - BLINK_S);
      return intoBlink <= 0 ? 1 : Math.abs(Math.cos((intoBlink / BLINK_S) * Math.PI));
    }
    rest -= gap;
  }
  return 1;
}

/** Blend factor for frame-rate independent easing at `rate` per second over a frame of `dt` seconds. */
export function easing(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

/** Moves `current` toward `target` by `blend` (see `easing`). */
export function damp(current: number, target: number, blend: number): number {
  return current + (target - current) * blend;
}

export interface Look {
  readonly yaw: number;
  readonly pitch: number;
}

/**
 * Head angles for a tap at normalised canvas coordinates (x right, y up, both in [-1, 1]).
 * Positive yaw turns the head toward screen right; positive pitch tips it down.
 */
export function lookAtTap(x: number, y: number): Look {
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return { yaw: clamp(x) * MAX_YAW, pitch: -clamp(y) * MAX_PITCH };
}

/** Head angles while nothing has been tapped for LOOK_HOLD_S seconds: a slow wander. */
export function idleLook(t: number): Look {
  return { yaw: Math.sin(t * 0.45) * 0.22, pitch: Math.sin(t * 0.31) * 0.06 };
}

/** A short squash-and-stretch hop after a tap: 0 at rest, peaks near 1 and settles within ~0.6 s. */
export function perk(sinceTap: number): number {
  if (sinceTap < 0 || sinceTap > 0.6) return 0;
  return Math.sin((sinceTap / 0.6) * Math.PI) * Math.exp(-sinceTap * 3);
}

/** A frame is janky when it took longer than about 1.5 vsyncs at 60 Hz. */
export const JANK_MS = 1000 / 60 + 8;
export const WARM_UP_MS = 1000;
export const RUN_MS = 20_000;
const WINDOW_MS = 500;

export interface PacingReading {
  /** Frames per second over the last full 0.5 s window (0 until the first window closes). */
  readonly liveFps: number;
  /** Average over the measured run so far (after the warm-up, capped at RUN_MS). */
  readonly averageFps: number;
  readonly frames: number;
  readonly elapsedMs: number;
  readonly worstMs: number;
  readonly janky: number;
  readonly complete: boolean;
}

export interface PacingMeter {
  /**
   * Records one frame. `sinceStartMs` is the time since the scene's first frame: frames in the warm-up or
   * after the RUN_MS run are left out of the totals. Returns true when a live window closed.
   */
  readonly tick: (dtMs: number, sinceStartMs: number) => boolean;
  readonly read: () => PacingReading;
}

/** Frame pacing counters held in a closure, so the render loop allocates nothing per frame. */
export function createPacingMeter(): PacingMeter {
  let frames = 0;
  let elapsedMs = 0;
  let worstMs = 0;
  let janky = 0;
  let windowFrames = 0;
  let windowMs = 0;
  let liveFps = 0;
  const tick = (dtMs: number, sinceStartMs: number): boolean => {
    if (sinceStartMs >= WARM_UP_MS && elapsedMs < RUN_MS) {
      frames += 1;
      elapsedMs += dtMs;
      if (dtMs > JANK_MS) janky += 1;
      if (dtMs > worstMs) worstMs = dtMs;
    }
    windowFrames += 1;
    windowMs += dtMs;
    if (windowMs < WINDOW_MS) return false;
    liveFps = (windowFrames * 1000) / windowMs;
    windowFrames = 0;
    windowMs = 0;
    return true;
  };
  const read = (): PacingReading => ({
    liveFps,
    averageFps: elapsedMs > 0 ? (frames * 1000) / elapsedMs : 0,
    frames,
    elapsedMs,
    worstMs,
    janky,
    complete: elapsedMs >= RUN_MS,
  });
  return { tick, read };
}
