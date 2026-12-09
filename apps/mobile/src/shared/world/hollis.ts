/**
 * `buildHollis()`: the whole character as a plain three.js rig with named parts, driven by the pose state
 * machine through a bank of springs (SPEC-036). Framework-agnostic: the browser preview and the r3f wrapper
 * both call `update(dt)` once a frame.
 * @complexity update: time O(CHANNEL_COUNT + parts) = O(1), no allocation per frame.
 */
import { CircleGeometry, Group, type Mesh, Sphere, Vector3 } from 'three';
import { BODY_Y, buildLegs, buildNotebook, buildShell, buildTail } from './hollis-body';
import { type Head, buildHead } from './hollis-head';
import { initialPoseState, transition, type Pose, type PoseState } from './pose-machine';
import { CH, TUNING, blink, createPoseTargets } from './pose-targets';
import { type Kit, createKit } from './scene-kit';
import { DOME } from './shell-dome';
import { createSpringBank } from './spring';
import { P } from './world-palette';

export interface HollisParts {
  readonly root: Group;
  readonly body: Group;
  readonly shell: Group;
  readonly headPivot: Group;
  readonly legs: readonly Group[];
  readonly paw: Group;
  readonly tail: Mesh;
  readonly notebook: Mesh;
  readonly pen: Mesh;
  readonly blob: Mesh;
}

export interface Hollis {
  readonly parts: HollisParts;
  /** The pose he is in now (a one-shot while it plays, then the pose underneath). */
  readonly pose: () => Pose;
  readonly setPose: (pose: Pose) => void;
  /** A tap at normalised view coordinates (x right, y up, in [−1, 1]). */
  readonly tap: (x: number, y: number) => void;
  readonly setReduceMotion: (on: boolean) => void;
  /** Shows the soft blob shadow under him (for renderers with shadow maps off). */
  readonly setBlobShadow: (on: boolean) => void;
  /** A world-space sphere around him, for tap hit tests. */
  readonly bounds: () => Sphere;
  readonly update: (dt: number) => void;
  readonly dispose: () => void;
}

export interface HollisOptions {
  readonly pose?: Pose;
  readonly reduceMotion?: boolean;
}

/** With reduce motion on, idle and one-shot movements play at this share of their size. */
const REDUCED_MOTION = 0.35;
const TAU = Math.PI * 2;

function assemble(kit: Kit): { readonly parts: HollisParts; readonly head: Head } {
  const root = new Group();
  root.name = 'hollis';
  const body = new Group();
  body.position.y = BODY_Y;
  const shell = buildShell(kit);
  const head = buildHead(kit);
  head.pivot.position.set(0, 0.36, DOME.z - 0.45);
  const { legs, paw, pen } = buildLegs(kit);
  const tail = buildTail(kit);
  const notebook = buildNotebook(kit);
  body.add(shell, head.pivot, ...legs, tail, notebook);
  const blob = kit.mesh(new CircleGeometry(1, 32), kit.flat(P.ink, 0.13), {
    at: [0, 0.012, 0.1],
    rot: [-Math.PI / 2, 0, 0],
    scale: [1.45, 1.75, 1],
  });
  blob.castShadow = false;
  blob.visible = false;
  root.add(blob, body);
  const parts = { root, body, shell, headPivot: head.pivot, legs, paw, tail, notebook, pen, blob };
  return { parts, head };
}

interface BodyFrame {
  breathPhase: number;
  clock: number;
  motion: number;
}

/** Writes breathing, the shell's roll and pitch, the tail, the paw and the props for one frame. */
function createBodyPose(parts: HollisParts): (v: Float32Array, f: BodyFrame) => void {
  const { body, tail, paw, notebook, pen } = parts;
  return (v, f) => {
    const b = Math.sin(f.breathPhase) * (v[CH.breath] ?? 1) * (0.4 + 0.6 * f.motion);
    body.scale.set(1 + b * 0.012, 1 + b * 0.03, 1 + b * 0.012);
    body.rotation.set(v[CH.shellPitch] ?? 0, 0, v[CH.shellRoll] ?? 0);
    tail.rotation.set(-Math.PI / 2 - 0.35, 0, Math.sin(f.clock * 2.1) * 0.3 * f.motion);
    const raise = v[CH.armRaise] ?? 0;
    paw.rotation.set(-raise * 0.45, 0, raise * 2.4 + (v[CH.armSwing] ?? 0));
    paw.scale.set(1, 1 + raise * 0.5, 1);
    const props = Math.max(0, Math.min(1.1, v[CH.props] ?? 0));
    notebook.visible = props > 0.02;
    pen.visible = notebook.visible;
    notebook.scale.setScalar(Math.max(0.001, props));
    pen.scale.setScalar(Math.max(0.001, props));
  };
}

export function buildHollis(options: HollisOptions = {}): Hollis {
  const kit = createKit();
  const { parts, head } = assemble(kit);
  const poseBody = createBodyPose(parts);
  const targets = createPoseTargets();
  const springs = createSpringBank(TUNING);
  let state: PoseState = initialPoseState(options.pose ?? 'idle');
  const f: BodyFrame = {
    breathPhase: 0,
    clock: 0,
    motion: options.reduceMotion === true ? REDUCED_MOTION : 1,
  };
  let first = true;
  const v = springs.value;
  const sphere = new Sphere();
  const centre = new Vector3();

  const update = (dt: number) => {
    const step = Math.min(Math.max(dt, 0), 0.1);
    f.clock += step;
    state = targets.write(state, f.clock, f.motion);
    springs.target.set(targets.out);
    if (first) {
      springs.snap();
      first = false;
    } else springs.step(step);
    f.breathPhase = (f.breathPhase + step * (v[CH.breathRate] ?? 0.28) * TAU) % TAU;
    poseBody(v, f);
    head.apply(v, blink(f.clock));
  };

  return {
    parts,
    pose: () => state.active,
    setPose: (pose) => {
      state = transition(state, { kind: 'pose', pose, at: f.clock });
    },
    tap: (x, y) => {
      state = transition(state, { kind: 'tap', x, y, at: f.clock });
    },
    setReduceMotion: (on) => {
      f.motion = on ? REDUCED_MOTION : 1;
    },
    setBlobShadow: (on) => {
      parts.blob.visible = on;
    },
    bounds: () => {
      centre.set(0, 0.9, 0.35);
      parts.root.localToWorld(centre);
      return sphere.set(centre, 1.55);
    },
    update,
    dispose: kit.dispose,
  };
}
