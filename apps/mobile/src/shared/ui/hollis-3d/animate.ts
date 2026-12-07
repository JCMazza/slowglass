/**
 * Per-frame pose for the 3D spike tortoise (dev only): breathing, blinking, tail and leg idles, the head
 * turn toward the last tap and a small hop. State lives in a closure and every write goes through three's
 * setters, so a frame is O(1) work over a fixed set of nodes.
 */
import { BODY_Y, type TortoiseParts } from './model';
import {
  LOOK_HOLD_S,
  breath,
  damp,
  easing,
  eyeOpenness,
  idleLook,
  lookAtTap,
  perk,
  type Look,
} from './motion';

/** The tortoise stands three-quarters on, head toward screen right. */
const ROOT_YAW = 0.5;
const MAX_LOCAL_YAW = 1.1;
const HEAD_RATE = 7;
const SHADOW_X = 1.35;
const SHADOW_Z = 1.7;

/** The latest tap in normalised canvas coordinates (x right, y up). `seq` changes on every tap. */
export interface Tap {
  readonly x: number;
  readonly y: number;
  readonly seq: number;
}

export type Animator = (t: number, dt: number, tap: Tap) => void;

const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

export function createAnimator(parts: TortoiseParts): Animator {
  let yaw = 0;
  let pitch = 0;
  let seq = 0;
  let tapAt = Number.NEGATIVE_INFINITY;
  let look: Look | null = null;
  parts.root.rotation.set(0, ROOT_YAW, 0);

  const poseBody = (t: number, hop: number) => {
    const b = breath(t);
    parts.body.position.setY(BODY_Y + b * 0.018 + hop * 0.24);
    parts.body.scale.set(1 + b * 0.012 - hop * 0.05, 1 + b * 0.03 + hop * 0.09, 1 + b * 0.012 - hop * 0.05);
    parts.shadow.scale.set(SHADOW_X * (1 - hop * 0.18), SHADOW_Z * (1 - hop * 0.18), 1);
    parts.tail.rotation.set(-Math.PI / 2 - 0.35, 0, Math.sin(t * 2.2) * 0.3);
    parts.legs.forEach((leg, i) => {
      leg.rotation.set(Math.sin(t * 0.9 + i * 1.7) * 0.05 + hop * 0.3, 0, 0);
    });
  };

  const poseHead = (t: number, dt: number) => {
    const held = look !== null && t - tapAt < LOOK_HOLD_S ? look : null;
    const target = held === null ? idleLook(t) : { yaw: held.yaw - ROOT_YAW, pitch: held.pitch };
    const targetYaw = clamp(target.yaw, MAX_LOCAL_YAW);
    // The pupils go first, then the head follows: it reads as attention rather than a servo.
    const lead = clamp(targetYaw - yaw, 1) * 0.035;
    const blend = easing(HEAD_RATE, dt);
    yaw = damp(yaw, targetYaw, blend);
    pitch = damp(pitch, target.pitch, blend);
    parts.headPivot.rotation.set(pitch + breath(t - 0.4) * 0.02, yaw, 0);
    const open = Math.max(0.08, eyeOpenness(t));
    parts.eyes.forEach((eye) => {
      eye.scale.setY(open);
    });
    parts.pupils.forEach((pupil) => {
      pupil.position.setX(lead);
    });
  };

  return (t, dt, tap) => {
    if (tap.seq !== seq) {
      seq = tap.seq;
      tapAt = t;
      look = lookAtTap(tap.x, tap.y);
    }
    poseBody(t, perk(t - tapAt));
    poseHead(t, dt);
  };
}
