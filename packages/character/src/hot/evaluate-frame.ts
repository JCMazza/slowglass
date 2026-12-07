/**
 * One rig frame for the W1-S1 spike (SPEC-021 design §6): clamp inputs → procedural layers (blink, breath,
 * glances) → springs (gaze 350 ms, neck 900 ms) → local TRS → affine → FK → finiteness guard. Runs on the
 * Reanimated UI thread inside one `useFrameCallback`; allocates nothing per frame.
 */
import { AFF, allFinite, composePose, TRS, trsToAffine } from './compose-pose';
import { stepBlink, stepBreath, stepGlance, type ProceduralState } from './procedural';
import { omegaFor, springStep } from './spring';
import { B, EYE, SPIKE_RIG, type BoneDef } from '../rig/spike-rig';

/** Input slots (SPEC-021 design §4 subset). */
export const IN = { gazeX: 0, gazeY: 1, neck: 2, blink: 3, reduceMotion: 4 } as const;
export const INPUT_COUNT = 5;
export const NECK_DEFAULT = 0.55;
/** SG-RIG-010: never update the pose more than 60 times a second (12 ms floor; 45 Hz on 90 Hz screens). */
export const MIN_STEP_MS = 12;
const MAX_STEP_MS = 50;
const GAZE_SETTLE_MS = 350;
const NECK_SETTLE_MS = 900;
/** Spring slots: [gazeX, vX, gazeY, vY, neck, vNeck]. */
const S_GX = 0;
const S_GY = 2;
const S_NECK = 4;

export interface RigState extends ProceduralState {
  readonly count: number;
  readonly parent: number[];
  readonly rest: number[];
  readonly trs: number[];
  readonly local: number[];
  readonly world: number[];
  /** World pose at rest, drawn for any frame that goes non-finite (SG-RIG-012). */
  readonly restWorld: number[];
  readonly springs: number[];
  /** Clamped copy of the inputs used this frame. */
  readonly inputs: number[];
  accum: number;
  breath: number;
  updates: number;
  nonFinite: boolean;
}

/** Build a state for `bones` (default: the spike rig). Allocates once, at mount. */
export function createRigState(seed: number, bones: readonly BoneDef[] = SPIKE_RIG): RigState {
  'worklet';
  const count = bones.length;
  const parent: number[] = [];
  const rest: number[] = [];
  for (const b of bones) {
    parent.push(b.parent);
    for (const v of b.rest) rest.push(v);
  }
  const local = new Array<number>(count * AFF).fill(0);
  const restWorld = new Array<number>(count * AFF).fill(0);
  trsToAffine(rest, local, count);
  composePose(parent, local, restWorld, count);
  return {
    count,
    parent,
    rest,
    trs: rest.slice(),
    local,
    world: restWorld.slice(),
    restWorld,
    springs: [0, 0, 0, 0, NECK_DEFAULT, 0],
    inputs: [0, 0, NECK_DEFAULT, 0, 0],
    accum: 0,
    breath: 0,
    updates: 0,
    nonFinite: false,
    seed: seed >>> 0,
    blinkT: -1,
    nextBlink: 1.5,
    doublePending: false,
    secondBlink: false,
    breathPhase: 0,
    glanceX: 0,
    glanceY: 0,
    glanceLeft: 0,
    nextGlance: 3,
    lid: 0,
    blinks: 0,
  };
}

function clampTo(v: number, lo: number, hi: number, fallback: number): number {
  'worklet';
  if (Number.isNaN(v)) return fallback;
  return v < lo ? lo : v > hi ? hi : v;
}

/** SG-RIG-013: NaN → default, ±∞ → range end. */
function clampInputs(raw: readonly number[], out: number[]): void {
  'worklet';
  out[IN.gazeX] = clampTo(raw[IN.gazeX] ?? 0, -1, 1, 0);
  out[IN.gazeY] = clampTo(raw[IN.gazeY] ?? 0, -1, 1, 0);
  out[IN.neck] = clampTo(raw[IN.neck] ?? NECK_DEFAULT, 0, 1, NECK_DEFAULT);
  out[IN.blink] = clampTo(raw[IN.blink] ?? 0, 0, 1, 0);
  out[IN.reduceMotion] = (raw[IN.reduceMotion] ?? 0) >= 0.5 ? 1 : 0;
}

/** Write the animated channels over the rest TRS. */
function pose(st: RigState): void {
  'worklet';
  const r = st.rest;
  const t = st.trs;
  const gx = st.springs[S_GX]!;
  const gy = st.springs[S_GY]!;
  const neck = st.springs[S_NECK]!;
  // Breathing lifts the shell a little and fills it out by under 1%.
  t[B.body * TRS + 1] = r[B.body * TRS + 1]! - st.breath * 1.5;
  t[B.body * TRS + 4] = r[B.body * TRS + 4]! * (1 + st.breath * 0.008);
  // Neck slides out of the shell; 0.55 is the rest pose.
  t[B.neck0 * TRS] = r[B.neck0 * TRS]! + (neck - NECK_DEFAULT) * 44;
  t[B.neck2 * TRS + 2] = r[B.neck2 * TRS + 2]! + gy * 0.05;
  t[B.head * TRS + 2] = r[B.head * TRS + 2]! + gy * 0.1;
  // Pupils lead; the head follows (eyes lead, art bible §3). The offset is clamped to a unit disc so a
  // diagonal gaze (gx and gy both at ±1) still keeps the whole pupil inside the eye white (SPEC-021 P2).
  const ox = gx;
  const oy = gy * 0.6;
  const reach = Math.sqrt(ox * ox + oy * oy);
  const k = reach > 1 ? (EYE.radius - EYE.pupil) / reach : EYE.radius - EYE.pupil;
  t[B.eye * TRS] = r[B.eye * TRS]! + ox * k;
  t[B.eye * TRS + 1] = r[B.eye * TRS + 1]! + oy * k;
  const shut = Math.max(st.lid, st.inputs[IN.blink]!);
  const restLid = r[B.lidUpper * TRS + 4]!;
  t[B.lidUpper * TRS + 4] = restLid + (1 - restLid) * shut;
}

/**
 * Advance the rig by `dtMs`. Returns false when the 60 Hz cap skipped the update.
 * @complexity time O(B) space O(1) extra
 * @bounds B ≤ 20 (hard 48)
 */
export function evaluateFrame(st: RigState, raw: readonly number[], dtMs: number): boolean {
  'worklet';
  st.accum += Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  if (st.accum < MIN_STEP_MS) return false;
  const dt = Math.min(st.accum, MAX_STEP_MS) / 1000;
  st.accum = 0;
  clampInputs(raw, st.inputs);
  const reduce = st.inputs[IN.reduceMotion] === 1;
  stepBlink(st, dt);
  st.breath = stepBreath(st, dt, reduce);
  stepGlance(st, dt, reduce);
  const gazeX = clampTo(st.inputs[IN.gazeX]! + st.glanceX, -1, 1, 0);
  const gazeY = clampTo(st.inputs[IN.gazeY]! + st.glanceY, -1, 1, 0);
  springStep(st.springs, S_GX, gazeX, omegaFor(GAZE_SETTLE_MS), dt);
  springStep(st.springs, S_GY, gazeY, omegaFor(GAZE_SETTLE_MS), dt);
  springStep(st.springs, S_NECK, st.inputs[IN.neck]!, omegaFor(NECK_SETTLE_MS), dt);
  pose(st);
  trsToAffine(st.trs, st.local, st.count);
  composePose(st.parent, st.local, st.world, st.count);
  if (!allFinite(st.world, st.count * AFF)) {
    for (let i = 0; i < st.count * AFF; i++) st.world[i] = st.restWorld[i]!;
    st.nonFinite = true;
  }
  st.updates += 1;
  return true;
}
