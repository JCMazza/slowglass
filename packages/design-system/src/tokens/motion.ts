/**
 * Motion tokens (art bible §9; SPEC-029 SG-UI-007, SG-UI-008). Slow is a feature: things settle rather than
 * arrive, and nothing overshoots. Under Reduce Motion every token becomes a crossfade of at most 200 ms.
 */
export const MOTION_TOKENS = ['press', 'settle', 'page', 'mood', 'ritual'] as const;
export type MotionToken = (typeof MOTION_TOKENS)[number];

/** Cubic-bezier control points. All y values sit in [0, 1], so no curve overshoots. */
export const EASING = {
  easeOut: [0.2, 0, 0, 1],
  easeInOut: [0.4, 0, 0.2, 1],
} as const;
export type EasingName = keyof typeof EASING;

export type MotionSpec =
  | {
      readonly kind: 'timing';
      readonly durationMs: number;
      readonly easing: EasingName;
      /** Points of travel for transform motion (0 = colour or opacity only). */
      readonly travel: number;
    }
  | {
      readonly kind: 'spring';
      /** Time to settle within 1% of the target. */
      readonly durationMs: number;
      readonly dampingRatio: number;
      readonly travel: number;
    }
  | { readonly kind: 'fade'; readonly durationMs: number };

export const MOTION: Readonly<Record<MotionToken, MotionSpec>> = {
  press: { kind: 'timing', durationMs: 120, easing: 'easeOut', travel: 0 },
  settle: { kind: 'spring', durationMs: 320, dampingRatio: 1, travel: 0 },
  page: { kind: 'timing', durationMs: 480, easing: 'easeInOut', travel: 24 },
  mood: { kind: 'timing', durationMs: 450, easing: 'easeInOut', travel: 0 },
  ritual: { kind: 'timing', durationMs: 1100, easing: 'easeInOut', travel: 0 },
};

/** The one motion allowed under Reduce Motion (art bible §9 `motion.reduced`). */
export const REDUCED_FADE_MS = 200;

/** The spec to run for a token, honouring Reduce Motion. O(1). */
export function motionFor(token: MotionToken, reduceMotion: boolean): MotionSpec {
  const spec = MOTION[token];
  if (!reduceMotion) return spec;
  return { kind: 'fade', durationMs: Math.min(REDUCED_FADE_MS, spec.durationMs) };
}

/** x(t) = 1 − (1 + ωt)e^(−ωt) reaches 99% at ωt ≈ 6.64. */
const SETTLE_99 = 6.64;

export interface SpringConfig {
  readonly mass: number;
  readonly stiffness: number;
  readonly damping: number;
  readonly overshootClamping: true;
}

/**
 * Physical spring parameters for a spring spec (mass 1). damping = 2·ζ·√k, so ζ ≥ 1 never oscillates; the
 * clamp is a second guard against overshoot when a spring starts with velocity.
 */
export function springConfig(spec: Extract<MotionSpec, { kind: 'spring' }>): SpringConfig {
  const omega = SETTLE_99 / (spec.durationMs / 1000);
  const stiffness = omega * omega;
  return {
    mass: 1,
    stiffness,
    damping: 2 * spec.dampingRatio * omega,
    overshootClamping: true,
  };
}
