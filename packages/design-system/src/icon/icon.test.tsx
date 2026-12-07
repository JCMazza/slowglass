import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react-native';
import manifest from '../../../../assets-src/icons/manifest.json';
import { ThemeProvider } from '../theme/theme-provider';
import { COLORS } from '../tokens/colors';
import { hairlineFor, Icon, isIconName } from './icon';
import { ICON_GRID, ICON_LABELS, ICON_NAMES, ICON_PATHS, ICON_STROKE } from './icons.generated';

const SVG_DIR = join(__dirname, '..', '..', '..', '..', 'assets-src', 'icons', 'svg');
const moves = (d: string): number => (d.match(/M/gu) ?? []).length;

test('SG-UI-017 SPEC-029/P5 every manifest icon is generated, with the SVG subpaths intact', () => {
  expect([...ICON_NAMES]).toEqual(manifest.icons.map((i) => i.name));
  expect(ICON_GRID).toBe(manifest.grid);
  expect(ICON_STROKE).toBe(manifest.stroke);
  for (const icon of manifest.icons) {
    const name = icon.name;
    if (!isIconName(name)) throw new Error(`not generated: ${name}`);
    const svg = readFileSync(join(SVG_DIR, `${name}.svg`), 'utf8');
    const shapes = (svg.match(/<(circle|ellipse|rect)\b/gu) ?? []).length;
    const pathMoves = [...svg.matchAll(/<path d="([^"]*)"/gu)].reduce((n, m) => n + moves(m[1] ?? ''), 0);
    expect(moves(ICON_PATHS[name])).toBe(shapes + pathMoves);
    expect(ICON_LABELS[name]).toBe(icon.label);
  }
});

test('SG-UI-017 the stroke renders as a 1.25 pt hairline at every size', async () => {
  for (const size of [16, 20, 24, 32, 48]) {
    expect(hairlineFor(size) * (size / ICON_GRID)).toBeCloseTo(ICON_STROKE, 10);
  }
  await render(<Icon name="lamp" size={48} />);
  const path = screen.getByTestId('skia-path', { includeHiddenElements: true });
  expect(path.props['strokeWidth']).toBeCloseTo(hairlineFor(48), 10);
  expect(path.props['path']).toBe(ICON_PATHS.lamp);
  expect(path.props['style']).toBe('stroke');
});

test('SG-UI-018 an unlabelled icon is hidden from assistive technology; a labelled one is an image', async () => {
  await render(
    <ThemeProvider pinned="lamplight">
      <Icon name="lamp" testID="plain" />
      <Icon name="crisis-help" label="Crisis help" tone="problem" />
    </ThemeProvider>,
  );
  const plain = screen.getByTestId('plain', { includeHiddenElements: true });
  expect(plain.props['importantForAccessibility']).toBe('no-hide-descendants');
  expect(screen.queryByRole('image', { name: 'The lamp' })).toBeNull();
  const labelled = screen.getByRole('image', { name: 'Crisis help' });
  expect(labelled).toBeOnTheScreen();
  const paths = screen.getAllByTestId('skia-path', { includeHiddenElements: true });
  expect(paths[1]?.props['color']).toBe(COLORS.lamplight.feedback.problem);
});

test('isIconName narrows a chapter manifest key (SPEC-027 homeTile.iconKey)', () => {
  expect(isIconName('potting-shed')).toBe(true);
  expect(isIconName('glasshouse-bench')).toBe(false);
  expect(isIconName('')).toBe(false);
});
