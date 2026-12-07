import { render, screen } from '@testing-library/react-native';
import { StyleSheet, useColorScheme, type TextStyle } from 'react-native';
import { ThemeProvider, selectTheme, useTheme } from '../theme/theme-provider';
import { COLORS } from '../tokens/colors';
import { FALLBACK_FAMILY, TYPE_SCALE, TYPE_VARIANTS } from '../tokens/type';
import { Heading, Text } from './text';

const styleOf = (id: string): TextStyle =>
  (StyleSheet.flatten(screen.getByTestId(id).props['style'] as never) as TextStyle | undefined) ?? {};

test('SG-UI-011 each variant uses the art-bible family, size and line height once fonts are loaded', async () => {
  await render(
    <ThemeProvider fontsLoaded>
      {TYPE_VARIANTS.map((v) => (
        <Text key={v} variant={v} testID={v}>
          Specimen
        </Text>
      ))}
    </ThemeProvider>,
  );
  for (const v of TYPE_VARIANTS) {
    const s = styleOf(v);
    expect(s.fontFamily).toBe(TYPE_SCALE[v].family);
    expect(s.fontSize).toBe(TYPE_SCALE[v].size);
    expect(s.lineHeight).toBe(TYPE_SCALE[v].lineHeight);
  }
  expect(styleOf('label').textTransform).toBe('uppercase');
  expect(styleOf('tabular').fontVariant).toEqual(['tabular-nums']);
  expect(TYPE_SCALE.letter.family.startsWith('Newsreader')).toBe(true); // Hollis's prose
  expect(TYPE_SCALE.body.family.startsWith('InstrumentSans')).toBe(true); // the person's words
});

test('SG-UI-012 every variant scales with OS text size to at least 200%', async () => {
  await render(
    <>
      {TYPE_VARIANTS.map((v) => (
        <Text key={v} variant={v} testID={v}>
          Specimen
        </Text>
      ))}
    </>,
  );
  for (const v of TYPE_VARIANTS) {
    const el = screen.getByTestId(v);
    expect(el.props['allowFontScaling']).toBe(true);
    const cap = el.props['maxFontSizeMultiplier'] as number;
    expect(cap === 0 || cap >= 2).toBe(true);
  }
});

test('SG-UI-013 before fonts load, text renders at once in the platform fallback with the right weight', async () => {
  await render(
    <Text variant="caption" testID="t">
      Specimen
    </Text>,
  );
  expect(screen.getByText('Specimen')).toBeOnTheScreen();
  const s = styleOf('t');
  expect(s.fontFamily).toBe(FALLBACK_FAMILY.serif);
  expect(s.fontStyle).toBe('italic');
});

test('Heading has the header role and tone colours come from the theme', async () => {
  await render(
    <ThemeProvider pinned="lamplight">
      <Heading level="display">The Bench</Heading>
      <Text tone="secondary" testID="soft">
        soft
      </Text>
    </ThemeProvider>,
  );
  expect(screen.getByRole('header', { name: 'The Bench' })).toBeOnTheScreen();
  expect(styleOf('soft').color).toBe(COLORS.lamplight.text.secondary);
});

test('a decorative Text is hidden from screen readers', async () => {
  await render(
    <Text decorative testID="d">
      repeat
    </Text>,
  );
  expect(screen.getByTestId('d', { includeHiddenElements: true }).props['importantForAccessibility']).toBe(
    'no',
  );
});

function Probe() {
  const t = useTheme();
  return <Text testID="probe">{`${t.name} ${String(t.reduceMotion)}`}</Text>;
}

test('SG-UI-009 with no pin the theme follows the OS scheme; SG-UI-010 a pin wins', async () => {
  expect(selectTheme(null, 'dark')).toBe('lamplight');
  expect(selectTheme(null, 'light')).toBe('daylight');
  expect(selectTheme(null, null)).toBe('daylight');
  expect(selectTheme('daylight', 'dark')).toBe('daylight');
  // The RN Jest preset mocks useColorScheme with a jest.fn returning 'light'.
  jest.mocked(useColorScheme).mockReturnValue('dark');
  await render(<Probe />);
  expect(screen.getByTestId('probe')).toHaveTextContent('lamplight false');
  await render(
    <ThemeProvider pinned="daylight" reduceMotion>
      <Probe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('probe')).toHaveTextContent('daylight true');
  jest.mocked(useColorScheme).mockReturnValue('light');
});

test('nested providers inherit what they leave undefined', async () => {
  await render(
    <ThemeProvider pinned="lamplight" reduceMotion>
      <ThemeProvider fontsLoaded>
        <Probe />
      </ThemeProvider>
    </ThemeProvider>,
  );
  expect(screen.getByTestId('probe')).toHaveTextContent('lamplight true');
});
