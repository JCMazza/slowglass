import { colorAt, THEME_NAMES } from '../tokens/colors';
import { PALETTE_CONTRAST_PAIRS } from '../tokens/palette.generated';
import { contrastRatio, luminance } from './contrast';
import { PRIMITIVE_PAIRS } from './pairs';

test('contrast maths matches WCAG reference values', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrastRatio('#777777', '#777777')).toBe(1);
  expect(luminance('#FFFFFF')).toBeCloseTo(1, 6);
  expect(Number.isNaN(contrastRatio('red', '#FFFFFF'))).toBe(true);
});

test('SG-UI-004 SPEC-029/P2 every palette and primitive colour pair meets its minimum in both themes', () => {
  const misses: string[] = [];
  for (const theme of THEME_NAMES) {
    for (const p of [...PALETTE_CONTRAST_PAIRS, ...PRIMITIVE_PAIRS]) {
      const fg = colorAt(theme, p.fg);
      const bg = colorAt(theme, p.bg);
      if (fg === undefined || bg === undefined) {
        misses.push(`${theme}: unknown token in ${p.fg} on ${p.bg}`);
        continue;
      }
      const ratio = contrastRatio(fg, bg);
      if (!(ratio >= p.min))
        misses.push(`${theme}: ${p.fg} on ${p.bg} = ${ratio.toFixed(2)} < ${p.min} (${p.use})`);
    }
  }
  expect(misses).toEqual([]);
});
