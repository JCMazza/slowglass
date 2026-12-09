/**
 * What each pose asks of Hollis's body, as spring targets over a fixed set of channels (SPEC-036 §6.4).
 * The rig feeds these into a SpringBank, so every change of pose is a weighted, settling move.
 * @complexity write: time O(CHANNEL_COUNT), space O(CHANNEL_COUNT), preallocated; no allocation per frame.
 */
import { ONE_SHOT_S, poseAge, resolve, tapStrength, type Pose, type PoseState } from './pose-machine';
import type { SpringTuning } from './spring';

/** Channel indices into the targets array. Angles are radians; the rest are 0..1 amounts unless noted. */
export const CH = {
  shellRoll: 0,
  shellPitch: 1,
  headYaw: 2,
  headPitch: 3,
  headRoll: 4,
  /** Head out of (+) or into (−) the shell, −1..1. */
  reach: 5,
  /** Upper lids: 0 wide open, 1 shut. */
  lidUpper: 6,
  /** Lower lids rising into a smile: 0 none, 1 a full "^ ^". */
  lidLower: 7,
  /** Pupils: −1..1 across the eye. */
  lookX: 8,
  lookY: 9,
  /** Front right leg raised (wave, pen). */
  armRaise: 10,
  /** Side-to-side swing of the raised leg, radians. */
  armSwing: 11,
  smile: 12,
  cheek: 13,
  /** Notebook and pen in (1) or away (0). */
  props: 14,
  /** Breathing depth (1 = normal) and rate (breaths per second). */
  breath: 15,
  breathRate: 16,
} as const;

type Channel = (typeof CH)[keyof typeof CH];
export const CHANNEL_COUNT = 17;

const SLOW: SpringTuning = { omega: 5, zeta: 0.85 };
const HEAD: SpringTuning = { omega: 6.5, zeta: 0.72 };
const QUICK: SpringTuning = { omega: 14, zeta: 0.8 };
const LIMB: SpringTuning = { omega: 9, zeta: 0.6 };

/** Spring per channel, in CH order. Pupils lead (quick), the head follows (softer), the body settles last. */
export const TUNING: readonly SpringTuning[] = [
  { omega: 7, zeta: 0.45 },
  SLOW,
  HEAD,
  HEAD,
  HEAD,
  SLOW,
  QUICK,
  { omega: 8, zeta: 0.9 },
  { omega: 16, zeta: 0.85 },
  { omega: 16, zeta: 0.85 },
  LIMB,
  { omega: 22, zeta: 0.5 },
  { omega: 8, zeta: 0.8 },
  SLOW,
  { omega: 7, zeta: 0.7 },
  { omega: 2, zeta: 1 },
  { omega: 2, zeta: 1 },
];

interface Pen {
  readonly set: (ch: Channel, v: number) => void;
  readonly add: (ch: Channel, v: number) => void;
  /** Moves a channel `k` of the way toward `v`. */
  readonly blend: (ch: Channel, v: number, k: number) => void;
}

interface Ctx {
  /** Global clock and seconds into the active pose. */
  t: number;
  age: number;
  /** Motion scale: 1 normally, lower with reduce motion. */
  m: number;
  /** Strength of the tap reaction (0 = none). */
  k: number;
}

const TAU = Math.PI * 2;
const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** 0→1→0 over a one-shot of `total` s, easing in over `edges[0]` s and out over the last `edges[1]` s. */
export function envelope(
  age: number,
  total: number,
  edges: readonly [number, number] = [0.35, 0.55],
): number {
  return smooth(age / edges[0]) * smooth((total - age) / edges[1]);
}

/** Glances for the idle look-around: [yaw, pitch, seconds held]. Springs turn the holds into slow turns. */
const GLANCES: readonly (readonly [number, number, number])[] = [
  [0, 0, 3.2],
  [0.42, -0.04, 2.3],
  [0.12, 0.1, 2.8],
  [-0.38, 0.02, 3.0],
  [0, -0.12, 2.1],
  [0.28, 0.12, 2.6],
  [-0.16, -0.02, 3.4],
];
const GLANCE_CYCLE = GLANCES.reduce((sum, g) => sum + g[2], 0);

export function glance(t: number): readonly [number, number] {
  let rest = ((t % GLANCE_CYCLE) + GLANCE_CYCLE) % GLANCE_CYCLE;
  for (const g of GLANCES) {
    if (rest < g[2]) return [g[0], g[1]];
    rest -= g[2];
  }
  return [0, 0];
}

/** 1 for `on` seconds of every `period`, easing at both ends; used for nods, scribble bursts, glances up. */
function pulse(t: number, period: number, on: number): number {
  const x = ((t % period) + period) % period;
  return smooth(x / 0.25) * smooth((on - x) / 0.25);
}

function idle(p: Pen, c: Ctx) {
  const [yaw, pitch] = glance(c.t);
  p.set(CH.headYaw, yaw * c.m);
  p.set(CH.headPitch, pitch * c.m);
  p.set(CH.lookX, yaw * 1.6);
  p.set(CH.lookY, -pitch * 2);
}

function wave(p: Pen, c: Ctx) {
  const e = envelope(c.age, ONE_SHOT_S.wave);
  p.set(CH.armRaise, e);
  p.set(CH.armSwing, Math.sin((c.age - 0.3) * TAU * 1.4) * 0.42 * e * c.m);
  p.set(CH.headRoll, -0.12 * e);
  p.set(CH.headPitch, -0.08 * e);
  p.set(CH.shellRoll, -0.05 * e);
  p.add(CH.smile, 0.6 * e);
  p.set(CH.lidLower, 0.35 * e);
  p.add(CH.cheek, 0.4 * e);
}

function happy(p: Pen, c: Ctx) {
  const e = envelope(c.age, ONE_SHOT_S.happy, [0.6, 0.7]);
  // A slow pleased tilt and a wiggle of the shell. No lift: a tortoise settles, he does not bounce.
  // Eyes close into contented crescents: the lids meet low, the lower ones lifted by the smile.
  p.set(CH.headRoll, 0.3 * e);
  p.set(CH.headPitch, -0.14 * e);
  p.set(CH.lidUpper, 0.12 + 0.7 * e);
  p.set(CH.lidLower, 0.5 * e);
  p.add(CH.smile, 0.65 * e);
  p.add(CH.cheek, 0.6 * e);
  p.set(CH.shellRoll, Math.sin(c.age * TAU * 1.25) * 0.075 * e * c.m);
}

function listening(p: Pen, c: Ctx) {
  const nod = pulse(c.t, 3.6, 0.7);
  p.set(CH.headRoll, 0.15 + Math.sin(c.t * 0.4) * 0.03 * c.m);
  p.set(CH.headPitch, -0.07 + nod * 0.08 * c.m);
  p.set(CH.reach, 0.8);
  p.set(CH.lidUpper, 0.02);
  p.set(CH.lookY, 0.15);
  p.add(CH.smile, 0.1);
}

function writing(p: Pen, c: Ctx) {
  // Every 7 s he looks up from the letter for a moment, then goes back to it.
  const up = pulse(c.t, 7, 1.3);
  const scribble = pulse(c.t, 3, 2.1) * (1 - up);
  p.set(CH.props, 1);
  p.set(CH.headPitch, 0.45 * (1 - up) + 0.02);
  p.set(CH.headYaw, 0.38 * (1 - up));
  p.set(CH.lookX, 0.45 * (1 - up));
  p.set(CH.lookY, -0.7 * (1 - up));
  p.set(CH.lidUpper, 0.38 * (1 - up) + 0.1);
  p.set(CH.armRaise, 0.42);
  p.set(CH.armSwing, Math.sin(c.t * 15) * 0.1 * scribble * c.m);
  p.set(CH.reach, 0.3);
}

function sitting(p: Pen, c: Ctx) {
  p.set(CH.lidUpper, 0.56);
  p.set(CH.breath, 0.85);
  p.set(CH.breathRate, 1 / 4.8);
  p.set(CH.headPitch, 0.1 + Math.sin(c.t * 0.2) * 0.02 * c.m);
  p.set(CH.headYaw, Math.sin(c.t * 0.13) * 0.08 * c.m);
  p.set(CH.lookY, -0.25);
  p.add(CH.smile, 0.15);
  p.add(CH.cheek, 0.1);
}

function sleepy(p: Pen, c: Ctx) {
  // Nods off over 5.5 s, catches himself, and starts again.
  const x = c.t % 7;
  const droop = x < 5.5 ? smooth(x / 5.5) : 0;
  p.set(CH.lidUpper, 0.84 + droop * 0.1);
  p.set(CH.breath, 1.3);
  p.set(CH.breathRate, 1 / 5.8);
  p.set(CH.headPitch, 0.14 + droop * 0.26 * c.m);
  p.set(CH.headRoll, 0.12);
  p.set(CH.reach, -0.55);
  p.set(CH.lookY, -0.3);
  p.set(CH.smile, 0.15);
}

const WRITERS: Readonly<Record<Pose, (p: Pen, c: Ctx) => void>> = {
  idle,
  wave,
  happy,
  listening,
  writing,
  sitting,
  sleepy,
};

const NEUTRAL: readonly number[] = [0, 0, 0, 0, 0, 0, 0.12, 0, 0, 0, 0, 0, 0.35, 0.6, 0, 1, 1 / 3.6];

function tapReaction(p: Pen, s: PoseState, c: Ctx) {
  const { k } = c;
  if (s.active === 'sleepy') {
    // A stir: the lids lift halfway and the head comes up a little, then he drifts off again.
    p.add(CH.lidUpper, -0.42 * k);
    p.add(CH.headPitch, -0.22 * k);
    p.add(CH.reach, 0.4 * k);
    return;
  }
  // He turns toward the tap with a small chin lift and a pleased squint.
  p.blend(CH.headYaw, s.tapX * 0.7, k);
  p.blend(CH.headPitch, -s.tapY * 0.3 - 0.1, k);
  p.blend(CH.lookX, s.tapX, k);
  p.blend(CH.lookY, s.tapY, k);
  p.add(CH.lidLower, 0.45 * k);
  p.add(CH.smile, 0.3 * k);
  p.add(CH.shellRoll, Math.sin((c.t - s.tapAt) * TAU * 2) * 0.04 * k * c.m);
}

export interface PoseTargets {
  readonly out: Float32Array;
  /** Resolves finished one-shots, writes every channel's target for `now`, and returns the resolved state. */
  readonly write: (state: PoseState, now: number, motion: number) => PoseState;
}

export function createPoseTargets(): PoseTargets {
  const out = new Float32Array(CHANNEL_COUNT);
  const pen: Pen = {
    set: (ch, v) => {
      out[ch] = v;
    },
    add: (ch, v) => {
      out[ch] = (out[ch] ?? 0) + v;
    },
    blend: (ch, v, k) => {
      const from = out[ch] ?? 0;
      out[ch] = from + (v - from) * k;
    },
  };
  const ctx: Ctx = { t: 0, age: 0, m: 1, k: 0 };
  const write = (state: PoseState, now: number, motion: number): PoseState => {
    const s = resolve(state, now);
    out.set(NEUTRAL);
    ctx.t = now;
    ctx.age = poseAge(s, now);
    ctx.m = motion;
    WRITERS[s.active](pen, ctx);
    ctx.k = tapStrength(s, now);
    if (ctx.k > 0) tapReaction(pen, s, ctx);
    return s;
  };
  return { out, write };
}

/** Blink amount (0 open, 1 shut) at time t: a blink every few seconds, sometimes a double. */
const BLINK_GAPS = [3.1, 4.4, 0.42, 3.6, 5.2] as const;
const BLINK_CYCLE = BLINK_GAPS.reduce((a, b) => a + b, 0);
const BLINK_S = 0.17;

export function blink(t: number): number {
  let rest = ((t % BLINK_CYCLE) + BLINK_CYCLE) % BLINK_CYCLE;
  for (const gap of BLINK_GAPS) {
    if (rest < gap) {
      const into = rest - (gap - BLINK_S);
      return into <= 0 ? 0 : Math.sin((into / BLINK_S) * Math.PI);
    }
    rest -= gap;
  }
  return 0;
}
