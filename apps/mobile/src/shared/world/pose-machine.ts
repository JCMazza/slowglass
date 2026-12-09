/**
 * Hollis's pose state machine (SPEC-036 §6.2). Pure: events in, a new state out. The animated numbers each
 * state asks for live in pose-targets.ts.
 *
 * Two kinds of pose: persistent ones he stays in until told otherwise (idle, listening, writing, sitting,
 * sleepy) and one-shots he plays once and then returns to the persistent pose underneath (wave, happy).
 * A tap never changes the pose; it starts a short reaction on top of it (a stir when he is sleepy).
 * @complexity transition and resolve: time O(1), space O(1).
 */

type PersistentPose = 'idle' | 'listening' | 'writing' | 'sitting' | 'sleepy';
export type OneShotPose = 'wave' | 'happy';
export type Pose = PersistentPose | OneShotPose;

export const POSES: readonly Pose[] = ['idle', 'wave', 'happy', 'listening', 'writing', 'sitting', 'sleepy'];

/** How long each one-shot plays before he goes back to the pose underneath, in seconds. */
export const ONE_SHOT_S: Readonly<Record<OneShotPose, number>> = { wave: 2.6, happy: 2.8 };

/** How long a tap reaction lasts, in seconds. */
export const TAP_S = 1.5;

export function isOneShot(pose: Pose): pose is OneShotPose {
  return pose === 'wave' || pose === 'happy';
}

export interface PoseState {
  /** The persistent pose he returns to. */
  readonly base: PersistentPose;
  /** What he is doing now: `base`, or a one-shot playing on top of it. */
  readonly active: Pose;
  /** Clock time (s) the active pose began. */
  readonly since: number;
  /** Clock time of the last tap (−Infinity before the first). */
  readonly tapAt: number;
  /** Where the last tap was, normalised to [−1, 1] (x right, y up) in the view. */
  readonly tapX: number;
  readonly tapY: number;
}

export type PoseEvent =
  | { readonly kind: 'pose'; readonly pose: Pose; readonly at: number }
  | { readonly kind: 'tap'; readonly x: number; readonly y: number; readonly at: number };

export function initialPoseState(pose: Pose = 'idle', at = 0): PoseState {
  const base: PersistentPose = isOneShot(pose) ? 'idle' : pose;
  return { base, active: pose, since: at, tapAt: Number.NEGATIVE_INFINITY, tapX: 0, tapY: 0 };
}

const clampUnit = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * Applies one event. Asking for the persistent pose he is already in keeps its clock (no restart), and asking
 * for the base pose while a one-shot plays does not cut the one-shot short.
 */
export function transition(state: PoseState, event: PoseEvent): PoseState {
  switch (event.kind) {
    case 'tap':
      return { ...state, tapAt: event.at, tapX: clampUnit(event.x), tapY: clampUnit(event.y) };
    case 'pose': {
      const { pose, at } = event;
      if (isOneShot(pose)) return { ...state, active: pose, since: at };
      // Already there, or asking for the pose under a playing one-shot: let the one-shot finish.
      if (pose === state.active || pose === state.base) return state;
      return { ...state, base: pose, active: pose, since: at };
    }
  }
}

/** Ends a finished one-shot: he goes back to the persistent pose, whose clock starts when the one-shot ended. */
export function resolve(state: PoseState, now: number): PoseState {
  const { active } = state;
  if (!isOneShot(active)) return state;
  const end = state.since + ONE_SHOT_S[active];
  return now >= end ? { ...state, active: state.base, since: end } : state;
}

/** Seconds into the active pose. */
export function poseAge(state: PoseState, now: number): number {
  return Math.max(0, now - state.since);
}

/** 0..1 strength of the tap reaction: rises fast, holds, eases out by TAP_S. 0 when there is no recent tap. */
export function tapStrength(state: PoseState, now: number): number {
  const age = now - state.tapAt;
  if (!(age >= 0 && age < TAP_S)) return 0;
  const rise = Math.min(1, age / 0.18);
  const fall = age < TAP_S * 0.55 ? 1 : 1 - (age - TAP_S * 0.55) / (TAP_S * 0.45);
  return rise * Math.max(0, fall);
}
