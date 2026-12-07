/**
 * Procedural layers for the rig spike (SPEC-021 design §6 `stepProcedural`): blink scheduler, breathing and
 * idle glances. Time comes from the frame clock; randomness from a seeded generator held in the state, so two
 * runs with the same seed and inputs are identical (SPEC-021 P3). All worklets; nothing allocates.
 */

/** The mutable part of the rig state these layers touch. */
export interface ProceduralState {
  /** mulberry32 state (uint32). */
  seed: number;
  /** Seconds into the current blink, or −1 when the eye is open. */
  blinkT: number;
  /** Seconds until the next blink starts. */
  nextBlink: number;
  /** A second blink follows this one (15% chance per blink). */
  doublePending: boolean;
  /** The blink in progress is the second of a double, so it cannot start another. */
  secondBlink: boolean;
  /** Breathing phase in radians. */
  breathPhase: number;
  /** Current idle glance offset (gaze units) and seconds it has left. */
  glanceX: number;
  glanceY: number;
  glanceLeft: number;
  nextGlance: number;
  /** Lid closure from blinking, 0 open .. 1 shut. */
  lid: number;
  /** Count of blinks started (tests read it; nothing else does). */
  blinks: number;
}

export const BLINK = {
  meanGapS: 4,
  minGapS: 0.6,
  doubleChance: 0.15,
  doubleGapS: 0.12,
  closeS: 0.07,
  holdS: 0.04,
  openS: 0.11,
} as const;
export const BREATH_HZ = 0.2;
export const GLANCE = { minGapS: 2.5, maxGapS: 6, minHoldS: 0.8, maxHoldS: 1.6, reach: 0.35 } as const;

/** mulberry32: next uniform in [0, 1). */
function nextRandom(st: ProceduralState): number {
  'worklet';
  st.seed = (st.seed + 0x6d2b79f5) >>> 0;
  let t = st.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Exponential gap with the scheduler's mean, floored so blinks never stutter. */
function blinkGap(st: ProceduralState): number {
  'worklet';
  const u = nextRandom(st);
  return Math.max(BLINK.minGapS, -Math.log(1 - u) * BLINK.meanGapS);
}

/** Lid closure along one blink: fast close, short hold, slower open. */
export function blinkCurve(t: number): number {
  'worklet';
  if (t < 0) return 0;
  if (t < BLINK.closeS) return t / BLINK.closeS;
  if (t < BLINK.closeS + BLINK.holdS) return 1;
  const o = t - BLINK.closeS - BLINK.holdS;
  return o < BLINK.openS ? 1 - o / BLINK.openS : 0;
}

const BLINK_TOTAL = BLINK.closeS + BLINK.holdS + BLINK.openS;

/**
 * Poisson blink scheduler with a 15% double blink (SPEC-021 design §5, art bible §9).
 * @complexity time O(1) space O(1)
 */
export function stepBlink(st: ProceduralState, dt: number): void {
  'worklet';
  if (st.blinkT >= 0) {
    st.blinkT += dt;
    if (st.blinkT >= BLINK_TOTAL) {
      st.blinkT = -1;
      st.secondBlink = st.doublePending;
      st.nextBlink = st.doublePending ? BLINK.doubleGapS : blinkGap(st);
      st.doublePending = false;
    }
  } else {
    st.nextBlink -= dt;
    if (st.nextBlink <= 0) {
      st.blinkT = 0;
      st.blinks += 1;
      st.doublePending = !st.secondBlink && nextRandom(st) < BLINK.doubleChance;
    }
  }
  st.lid = blinkCurve(st.blinkT);
}

/** Breathing at 0.2 Hz; held at rest under Reduce Motion. Returns −1..1. */
export function stepBreath(st: ProceduralState, dt: number, reduceMotion: boolean): number {
  'worklet';
  if (reduceMotion) {
    st.breathPhase = 0;
    return 0;
  }
  st.breathPhase = (st.breathPhase + 2 * Math.PI * BREATH_HZ * dt) % (2 * Math.PI);
  return Math.sin(st.breathPhase);
}

/** Occasional idle glances; none under Reduce Motion. */
export function stepGlance(st: ProceduralState, dt: number, reduceMotion: boolean): void {
  'worklet';
  if (reduceMotion) {
    st.glanceX = 0;
    st.glanceY = 0;
    st.glanceLeft = 0;
    return;
  }
  if (st.glanceLeft > 0) {
    st.glanceLeft -= dt;
    if (st.glanceLeft <= 0) {
      st.glanceX = 0;
      st.glanceY = 0;
      st.nextGlance = GLANCE.minGapS + nextRandom(st) * (GLANCE.maxGapS - GLANCE.minGapS);
    }
    return;
  }
  st.nextGlance -= dt;
  if (st.nextGlance > 0) return;
  st.glanceX = (nextRandom(st) * 2 - 1) * GLANCE.reach;
  st.glanceY = (nextRandom(st) * 2 - 1) * GLANCE.reach * 0.5;
  st.glanceLeft = GLANCE.minHoldS + nextRandom(st) * (GLANCE.maxHoldS - GLANCE.minHoldS);
}
