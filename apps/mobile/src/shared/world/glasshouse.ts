/**
 * `buildGlasshouse({ timeOfDay })`: Hollis's home as a toy diorama, with its light. One shadow-casting
 * directional light (sun by day, moon by night), a hemisphere fill, and the standing lamp's point light, which
 * is always present (at 0 by day) so changing the time never recompiles a shader.
 * A change of time of day blends over LIGHT_TRANSITION_S with a smoothstep.
 * @complexity update: O(sways) = O(1) per frame; during a light change also O(sky vertices) ≈ 325.
 */
import {
  BackSide,
  BufferAttribute,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
} from 'three';
import { buildFrame, buildGlass, buildLawnDecor, buildPlinth } from './glasshouse-frame';
import { buildBench, buildFloorPlants, buildLamp, buildTeaTable, type Sway } from './glasshouse-props';
import { buildLetterbox } from './letterbox';
import { type Kit, createKit } from './scene-kit';
import { REDUCED_MOTION } from './spring';
import {
  LIGHTING,
  LIGHT_TRANSITION_S,
  type Lighting,
  type Rgb,
  type TimeOfDay,
  mixLighting,
  smoothstep,
} from './time-of-day';

export interface GlasshouseOptions {
  readonly timeOfDay?: TimeOfDay;
  /** Shadow map on the sun (default true). Turn off on weak GPUs; Hollis then shows a blob shadow. */
  readonly shadows?: boolean;
  readonly reduceMotion?: boolean;
}

export interface Glasshouse {
  readonly root: Group;
  readonly timeOfDay: () => TimeOfDay;
  /** Blends to a new time of day (instantly with `immediate`, e.g. on first mount or with reduce motion). */
  readonly setTimeOfDay: (next: TimeOfDay, immediate?: boolean) => void;
  readonly setLetter: (waiting: boolean) => void;
  readonly setReduceMotion: (on: boolean) => void;
  /** Turns the sun's shadow map on or off (the Canvas must match). */
  readonly setShadows: (on: boolean) => void;
  readonly update: (dt: number) => void;
  readonly dispose: () => void;
}

const SKY_R = 60;
const SHADOW_EXTENT = 7;

function buildSky(kit: Kit): { readonly mesh: Mesh; readonly paint: (l: Lighting) => void } {
  const geometry = kit.keep(new SphereGeometry(SKY_R, 20, 12));
  const pos = geometry.getAttribute('position');
  const colours = new Float32Array(pos.count * 3);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  const mesh = new Mesh(
    geometry,
    kit.keep(new MeshBasicMaterial({ vertexColors: true, side: BackSide, depthWrite: false })),
  );
  mesh.renderOrder = -1;
  const top = new Color();
  const horizon = new Color();
  const c = new Color();
  const paint = (l: Lighting) => {
    top.setRGB(l.skyTop[0], l.skyTop[1], l.skyTop[2], 'srgb');
    horizon.setRGB(l.skyHorizon[0], l.skyHorizon[1], l.skyHorizon[2], 'srgb');
    for (let i = 0; i < pos.count; i += 1) {
      const k = smoothstep((pos.getY(i) / SKY_R + 0.05) * 1.6);
      c.copy(horizon).lerp(top, k);
      colours[i * 3] = c.r;
      colours[i * 3 + 1] = c.g;
      colours[i * 3 + 2] = c.b;
    }
    geometry.getAttribute('color').needsUpdate = true;
  };
  return { mesh, paint };
}

function buildSun(shadows: boolean): DirectionalLight {
  const sun = new DirectionalLight('#FFFFFF', 2);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -SHADOW_EXTENT;
  sun.shadow.camera.right = SHADOW_EXTENT;
  sun.shadow.camera.top = SHADOW_EXTENT;
  sun.shadow.camera.bottom = -SHADOW_EXTENT;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 40;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.target.position.set(0, 0.8, 0);
  return sun;
}

const setRgb = (c: Color, v: Rgb) => c.setRGB(v[0], v[1], v[2], 'srgb');

interface Lit {
  readonly root: Group;
  readonly sways: readonly Sway[];
  readonly setLetter: (waiting: boolean) => void;
  readonly updateLetter: (dt: number) => void;
  /** Applies one look to the sky, sun, fill, lamp and glass. */
  readonly apply: (l: Lighting) => void;
  readonly setShadows: (on: boolean) => void;
}

/** Builds every part and the lights, and returns how to light them. */
function assemble(kit: Kit, shadows: boolean): Lit {
  const root = new Group();
  root.name = 'glasshouse';
  const sky = buildSky(kit);
  const glass = buildGlass(kit);
  const bench = buildBench(kit);
  const lamp = buildLamp(kit);
  const letterbox = buildLetterbox(kit);
  const sways: readonly Sway[] = [...bench.sways, ...buildFloorPlants(kit)];
  const sun = buildSun(shadows);
  const fill = new HemisphereLight('#FFFFFF', '#FFFFFF', 1);
  root.add(sky.mesh, buildPlinth(kit), buildFrame(kit), glass.mesh, buildLawnDecor(kit), bench.group);
  root.add(...sways.slice(bench.sways.length).map((s) => s.pivot), lamp.group, buildTeaTable(kit));
  root.add(letterbox.group, sun, sun.target, fill);
  const setShadows = (on: boolean) => {
    sun.castShadow = on;
  };
  const bulbOff = new Color('#FFF6DE');
  const bulbOn = new Color('#FFD27A');
  const apply = (l: Lighting) => {
    sky.paint(l);
    setRgb(sun.color, l.sun);
    sun.intensity = l.sunIntensity;
    sun.position.set(l.sunFrom[0] * 2.2, l.sunFrom[1] * 2.2, l.sunFrom[2] * 2.2);
    setRgb(fill.color, l.fillSky);
    setRgb(fill.groundColor, l.fillGround);
    fill.intensity = l.fillIntensity;
    lamp.light.intensity = l.lamp;
    lamp.bulb.color.copy(bulbOff).lerp(bulbOn, l.bulb);
    setRgb(glass.material.color, l.glass);
  };
  return { root, sways, setLetter: letterbox.setLetter, updateLetter: letterbox.update, apply, setShadows };
}

export function buildGlasshouse(options: GlasshouseOptions = {}): Glasshouse {
  const kit = createKit();
  const { root, sways, setLetter, updateLetter, apply, setShadows } = assemble(
    kit,
    options.shadows !== false,
  );
  let now: TimeOfDay = options.timeOfDay ?? 'afternoon';
  let from: Lighting = LIGHTING[now];
  let progress = 1;
  let clock = 0;
  let motion = options.reduceMotion === true ? REDUCED_MOTION : 1;
  apply(from);

  return {
    root,
    timeOfDay: () => now,
    setTimeOfDay: (next, immediate = false) => {
      if (next === now && !immediate) return;
      from = progress >= 1 ? LIGHTING[now] : mixLighting(from, LIGHTING[now], smoothstep(progress));
      now = next;
      progress = immediate ? 1 : 0;
      if (immediate) apply(LIGHTING[now]);
    },
    setLetter,
    setShadows,
    setReduceMotion: (on) => {
      motion = on ? REDUCED_MOTION : 1;
    },
    update: (dt) => {
      const step = Math.min(Math.max(dt, 0), 0.1);
      clock += step;
      if (progress < 1) {
        progress = Math.min(1, progress + step / LIGHT_TRANSITION_S);
        apply(mixLighting(from, LIGHTING[now], smoothstep(progress)));
      }
      sways.forEach((s) => {
        const a = Math.sin(clock * s.rate + s.phase) * s.amp * motion;
        s.pivot.rotation.set(a * 0.6, 0, a);
      });
      updateLetter(step);
    },
    dispose: kit.dispose,
  };
}
