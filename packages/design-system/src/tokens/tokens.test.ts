import palette from '../../../../design/palette.json';
import { colorAt, COLORS, THEME_NAMES } from './colors';
import { PAPER_LAYERS, ELEVATIONS } from './elevation';
import {
  PALETTE_CONTRAST_PAIRS,
  PALETTE_VERSION,
  RING_INKS,
  RING_QUIET,
  RING_REST,
  SCUTE_SWATCHES,
} from './palette.generated';
import { RADIUS, SPACE } from './space';

type Pigments = Record<string, { readonly hex: string }>;
type Themes = Record<string, Record<string, string>>;
const pigments: Pigments = palette.pigments;
const themes: Themes = palette.themes;

const keysOf = (t: string): string[] =>
  Object.entries(COLORS[t as 'daylight']).flatMap(([g, v]) => Object.keys(v).map((k) => `${g}.${k}`));

test('SG-UI-001 SG-UI-002 SPEC-029/P1 every semantic token equals its palette pigment, in every theme', () => {
  const drift: string[] = [];
  for (const theme of THEME_NAMES) {
    const source = themes[theme];
    expect(source).toBeDefined();
    for (const [key, pigment] of Object.entries(source ?? {})) {
      const want = pigments[pigment]?.hex;
      if (colorAt(theme, key) !== want)
        drift.push(`${theme}.${key}: ${String(colorAt(theme, key))} != ${String(want)}`);
    }
    expect(keysOf(theme).sort()).toEqual(Object.keys(source ?? {}).sort());
  }
  // A palette edit without `node design/scripts/tokens.mjs` lands here, naming the token.
  expect(drift).toEqual([]);
});

test('SG-UI-003 both themes expose the same semantic keys', () => {
  expect(keysOf('lamplight')).toEqual(keysOf('daylight'));
  expect(Object.keys(themes).sort()).toEqual([...THEME_NAMES].sort());
});

test('SG-UI-001 swatches, ring inks, contrast pairs and version are generated from the palette', () => {
  expect(PALETTE_VERSION).toBe(palette.version);
  expect(SCUTE_SWATCHES).toEqual(
    palette.scuteSwatches.map(({ id, name, base, light, shadow }) => ({ id, name, base, light, shadow })),
  );
  expect(RING_INKS).toEqual(palette.rings.inks);
  expect(RING_QUIET).toBe(palette.rings.quiet.hex);
  expect(RING_REST).toBe(palette.rings.rest.hex);
  expect(PALETTE_CONTRAST_PAIRS).toEqual(
    palette.contrastRules.pairs.map(({ fg, bg, min, use }) => ({ fg, bg, min, use })),
  );
});

test('colorAt returns undefined for unknown or malformed keys', () => {
  expect(colorAt('daylight', 'surface.nope')).toBeUndefined();
  expect(colorAt('daylight', 'nope.card')).toBeUndefined();
  expect(colorAt('daylight', 'surface')).toBeUndefined();
});

test('SG-UI-005 spacing sits on a 4 pt base and layout steps on the 8 pt grid', () => {
  const { hair, none, ...steps } = SPACE;
  expect(hair).toBe(2);
  expect(none).toBe(0);
  for (const v of Object.values(steps)) expect(v % 4).toBe(0);
  for (const v of [SPACE.sm, SPACE.lg, SPACE.xl, SPACE.xxl, SPACE.xxxl]) expect(v % 8).toBe(0);
  expect(RADIUS.paper).toBeLessThan(RADIUS.control);
});

test('SG-UI-006 elevation is paper layers: surfaces and hairline edges, no shadows', () => {
  for (const e of ELEVATIONS) {
    const layer = PAPER_LAYERS[e];
    expect(layer.surface.startsWith('surface.')).toBe(true);
    expect(layer.edge === null || layer.edge.startsWith('line.')).toBe(true);
    expect(Object.keys(layer).sort()).toEqual(['edge', 'surface', 'underlay']);
    expect(layer.underlay).toBeGreaterThanOrEqual(0);
  }
});
