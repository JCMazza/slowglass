/**
 * Where the camera sits: two framings (close on Hollis, or the whole diorama), fitted to the canvas's aspect so
 * nothing is cropped on a narrow phone, plus a slow drift so the world never looks like a still. Pure maths.
 * @complexity time O(1), space O(1); the returned pose is one object owned by the rig, rewritten each call.
 */

export type Framing = 'hollis' | 'diorama';

export const FOV_DEG = 34;

interface Shot {
  readonly target: readonly [number, number, number];
  /** Half the width and half the height that must stay in view around the target. */
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly azimuth: number;
  readonly elevation: number;
}

/** Where Hollis stands in the glasshouse. */
export const HOLLIS_SPOT = [0.2, 0, 0.45] as const;

const SHOTS: Readonly<Record<Framing, Shot>> = {
  hollis: { target: [0.62, 1.75, 1.15], halfWidth: 2.05, halfHeight: 1.6, azimuth: 0.3, elevation: 0.26 },
  diorama: { target: [0.2, 1.7, 0], halfWidth: 6.3, halfHeight: 4.4, azimuth: 0.42, elevation: 0.36 },
};

interface CameraPose {
  readonly position: [number, number, number];
  readonly target: [number, number, number];
  /** The shot's azimuth without drift: Hollis turns to face it. */
  readonly facing: number;
}

export interface CameraRig {
  readonly pose: (framing: Framing, aspect: number, t: number) => CameraPose;
  /** 1 normally, 0 with reduce motion (no drift). */
  readonly setMotion: (motion: number) => void;
}

/** Distance at which a box of `halfWidth` × `halfHeight` fills the view for this aspect. */
export function fitDistance(halfWidth: number, halfHeight: number, aspect: number): number {
  const tan = Math.tan((FOV_DEG * Math.PI) / 360);
  const safeAspect = Math.max(0.2, aspect);
  return Math.max(halfWidth / (tan * safeAspect), halfHeight / tan);
}

const TAU = Math.PI * 2;

export function createCameraRig(): CameraRig {
  const out = { position: [0, 0, 0], target: [0, 0, 0], facing: 0 } satisfies CameraPose;
  let motion = 1;
  const pose = (framing: Framing, aspect: number, t: number): CameraPose => {
    const shot = SHOTS[framing];
    const az = shot.azimuth + Math.sin((t * TAU) / 38) * 0.055 * motion;
    const el = shot.elevation + Math.sin((t * TAU) / 29) * 0.025 * motion;
    const d =
      fitDistance(shot.halfWidth, shot.halfHeight, aspect) * (1 + Math.sin((t * TAU) / 45) * 0.015 * motion);
    const [tx, ty, tz] = shot.target;
    out.target[0] = tx;
    out.target[1] = ty;
    out.target[2] = tz;
    out.position[0] = tx + d * Math.sin(az) * Math.cos(el);
    out.position[1] = ty + d * Math.sin(el);
    out.position[2] = tz + d * Math.cos(az) * Math.cos(el);
    out.facing = shot.azimuth;
    return out;
  };
  return {
    pose,
    setMotion: (m) => {
      motion = m;
    },
  };
}
