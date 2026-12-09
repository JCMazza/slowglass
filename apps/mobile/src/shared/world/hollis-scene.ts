/**
 * Hollis in his glasshouse, ready to render: the one object both the browser preview and the native wrapper
 * mount. Owns the camera framing and the tap hit test; everything else is delegated to the rig and the world.
 * @complexity update: O(1) per frame; tap: one ray–sphere test, O(1).
 */
import { Group, type PerspectiveCamera, Raycaster, Vector2 } from 'three';
import { type Framing, HOLLIS_SPOT, createCameraRig } from './camera-rig';
import { type Glasshouse, buildGlasshouse } from './glasshouse';
import { type Hollis, buildHollis } from './hollis';
import type { Pose } from './pose-machine';
import type { TimeOfDay } from './time-of-day';

export interface HollisSceneOptions {
  readonly pose?: Pose;
  readonly timeOfDay?: TimeOfDay;
  readonly framing?: Framing;
  readonly reduceMotion?: boolean;
  readonly shadows?: boolean;
}

export interface HollisScene {
  readonly root: Group;
  readonly hollis: Hollis;
  readonly world: Glasshouse;
  readonly setPose: (pose: Pose) => void;
  readonly setTimeOfDay: (timeOfDay: TimeOfDay) => void;
  readonly setFraming: (framing: Framing) => void;
  readonly setReduceMotion: (on: boolean) => void;
  readonly setLetter: (waiting: boolean) => void;
  /** Sun shadow map on, or off with a blob shadow under Hollis instead. Keep the Canvas `shadows` in step. */
  readonly setShadows: (on: boolean) => void;
  /**
   * A tap at normalised device coordinates (x right, y up, in [−1, 1]). Hollis always looks toward it; returns
   * true when it landed on him (the caller's cue for `onHollisTap`).
   */
  readonly tap: (x: number, y: number, camera: PerspectiveCamera) => boolean;
  /** Advances the scene and places the camera for this frame. */
  readonly update: (dt: number, camera: PerspectiveCamera) => void;
  readonly dispose: () => void;
}

function buildCast(options: HollisSceneOptions): { readonly hollis: Hollis; readonly world: Glasshouse } {
  const reduceMotion = options.reduceMotion === true;
  const hollis = buildHollis({ pose: options.pose ?? 'idle', reduceMotion });
  const world = buildGlasshouse({
    timeOfDay: options.timeOfDay ?? 'afternoon',
    shadows: options.shadows !== false,
    reduceMotion,
  });
  hollis.setBlobShadow(options.shadows === false);
  return { hollis, world };
}

export function createHollisScene(options: HollisSceneOptions = {}): HollisScene {
  let reduce = options.reduceMotion === true;
  let framing: Framing = options.framing ?? 'hollis';
  const { hollis, world } = buildCast(options);
  const root = new Group();
  root.name = 'hollis-world';
  hollis.parts.root.position.set(HOLLIS_SPOT[0], HOLLIS_SPOT[1], HOLLIS_SPOT[2]);
  root.add(world.root, hollis.parts.root);
  const rig = createCameraRig();
  rig.setMotion(reduce ? 0 : 1);
  const ray = new Raycaster();
  const ndc = new Vector2();
  let clock = 0;

  const place = (camera: PerspectiveCamera) => {
    const shot = rig.pose(framing, camera.aspect, clock);
    camera.position.set(shot.position[0], shot.position[1], shot.position[2]);
    camera.lookAt(shot.target[0], shot.target[1], shot.target[2]);
    hollis.parts.root.rotation.set(0, shot.facing, 0);
  };

  return {
    root,
    hollis,
    world,
    setPose: hollis.setPose,
    setTimeOfDay: (t) => {
      world.setTimeOfDay(t, reduce);
    },
    setFraming: (f) => {
      framing = f;
    },
    setReduceMotion: (on) => {
      reduce = on;
      rig.setMotion(on ? 0 : 1);
      hollis.setReduceMotion(on);
      world.setReduceMotion(on);
    },
    setLetter: world.setLetter,
    setShadows: (on) => {
      world.setShadows(on);
      hollis.setBlobShadow(!on);
    },
    tap: (x, y, camera) => {
      ndc.set(x, y);
      ray.setFromCamera(ndc, camera);
      const hit = ray.ray.intersectsSphere(hollis.bounds());
      // He looks where you tapped; a tap on him reads as a tap straight at him.
      hollis.tap(hit ? 0 : x, hit ? 0 : y);
      return hit;
    },
    update: (dt, camera) => {
      clock += Math.min(Math.max(dt, 0), 0.1);
      place(camera);
      hollis.update(dt);
      world.update(dt);
    },
    dispose: () => {
      hollis.dispose();
      world.dispose();
    },
  };
}
