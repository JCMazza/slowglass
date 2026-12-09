/**
 * Time of day for the glasshouse: which of four looks an hour maps to, and the light each look uses.
 * Pure data and maths (no three.js), so the mapping and the blends are tested without a GL context.
 * @complexity time O(1) space O(1) for every function here.
 */

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export const TIMES_OF_DAY: readonly TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night'];

/** Same edges as the home greeting: 05–11 morning, 12–16 afternoon, 17–21 evening, otherwise night. */
export function timeOfDayForHour(hour: number): TimeOfDay {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 22) return 'evening';
  return 'night';
}

/** A linear RGB-ish triple in [0, 1] (sRGB values; three converts them when they are applied). */
export type Rgb = readonly [number, number, number];
type Vec3 = readonly [number, number, number];

export interface Lighting {
  /** Sky dome: top and horizon. */
  readonly skyTop: Rgb;
  readonly skyHorizon: Rgb;
  /** The one shadow-casting light: sun by day, moon by night. `sunFrom` points from the scene toward it. */
  readonly sun: Rgb;
  readonly sunIntensity: number;
  readonly sunFrom: Vec3;
  /** Soft fill from the sky and bounce from the lawn. */
  readonly fillSky: Rgb;
  readonly fillGround: Rgb;
  readonly fillIntensity: number;
  /** The standing lamp's light (0 = off) and its bulb's glow (0 = cold glass, 1 = lit). */
  readonly lamp: number;
  readonly bulb: number;
  /** The glass panes' tint. */
  readonly glass: Rgb;
}

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const rgb = hexToRgb;

/**
 * The four looks. Palette: butter cream, cobalt, mint, marigold, tomato, fig; night is Lamplight navy
 * (#10263A) with the lamp on.
 */
export const LIGHTING: Readonly<Record<TimeOfDay, Lighting>> = {
  morning: {
    skyTop: rgb('#BFE3F2'),
    skyHorizon: rgb('#FFF3CF'),
    sun: rgb('#FFE6BA'),
    sunIntensity: 2.3,
    sunFrom: [-5, 4.2, 4],
    fillSky: rgb('#FFF3CF'),
    fillGround: rgb('#BDEBD0'),
    fillIntensity: 1.35,
    lamp: 0,
    bulb: 0,
    glass: rgb('#DDF1FA'),
  },
  afternoon: {
    skyTop: rgb('#8FCBEA'),
    skyHorizon: rgb('#E4F4F7'),
    sun: rgb('#FFFBF0'),
    sunIntensity: 2.6,
    sunFrom: [2.5, 7, 4.5],
    fillSky: rgb('#E8F6FF'),
    fillGround: rgb('#BDEBD0'),
    fillIntensity: 1.3,
    lamp: 0,
    bulb: 0,
    glass: rgb('#D6EEFA'),
  },
  evening: {
    skyTop: rgb('#F6A37A'),
    skyHorizon: rgb('#FFD9A0'),
    sun: rgb('#FFB070'),
    sunIntensity: 2.0,
    sunFrom: [6, 2.4, 2.5],
    fillSky: rgb('#FFD2A8'),
    fillGround: rgb('#8FB89C'),
    fillIntensity: 1.1,
    lamp: 6,
    bulb: 0.6,
    glass: rgb('#FFE0C2'),
  },
  night: {
    skyTop: rgb('#0B1C2C'),
    skyHorizon: rgb('#10263A'),
    sun: rgb('#8FA8E0'),
    sunIntensity: 0.8,
    sunFrom: [-3, 6, 3],
    fillSky: rgb('#5D7FB5'),
    fillGround: rgb('#1C3A55'),
    fillIntensity: 1.05,
    lamp: 22,
    bulb: 1,
    glass: rgb('#26476A'),
  },
};

/** Written as a weighted sum so both ends are exact (no a + (b − a) rounding at k = 1). */
const mix = (a: number, b: number, k: number) => a * (1 - k) + b * k;
const mix3 = (a: Vec3, b: Vec3, k: number): [number, number, number] => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
  mix(a[2], b[2], k),
];

/** Blends two looks; k is clamped to [0, 1]. mixLighting(a, b, 0) = a and mixLighting(a, b, 1) = b. */
export function mixLighting(a: Lighting, b: Lighting, k: number): Lighting {
  const t = Math.max(0, Math.min(1, k));
  return {
    skyTop: mix3(a.skyTop, b.skyTop, t),
    skyHorizon: mix3(a.skyHorizon, b.skyHorizon, t),
    sun: mix3(a.sun, b.sun, t),
    sunIntensity: mix(a.sunIntensity, b.sunIntensity, t),
    sunFrom: mix3(a.sunFrom, b.sunFrom, t),
    fillSky: mix3(a.fillSky, b.fillSky, t),
    fillGround: mix3(a.fillGround, b.fillGround, t),
    fillIntensity: mix(a.fillIntensity, b.fillIntensity, t),
    lamp: mix(a.lamp, b.lamp, t),
    bulb: mix(a.bulb, b.bulb, t),
    glass: mix3(a.glass, b.glass, t),
  };
}

/** Seconds a change of time of day takes to settle. */
export const LIGHT_TRANSITION_S = 2.4;

/** Smoothstep: eases in and out, so a change of light never starts or stops with a jolt. */
export function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}
