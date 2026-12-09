/** The stand-in Hollis (SPEC-031 §6.2, SG-ONBOARD-017). Pixels are checked on the emulator; here, structure. */
import '../../../../__tests__/design-system-mocks';
import { render, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { ThemeProvider } from '../../../shared/ui/index';
import { HollisFigure } from './hollis-figure';
import { fan, SCUTES } from './hollis-geometry';

test('his shell has 13 scutes and the progress dome one wedge per question', () => {
  expect(SCUTES).toHaveLength(13);
  expect(new Set(SCUTES).size).toBe(13);
  expect(fan(6)).toHaveLength(6);
  for (const d of SCUTES) expect(d).toMatch(/^M [\d.]+ [\d.]+ A .* Z$/);
});

test.each([
  ['idle', 'Wren the tortoise, resting'],
  ['wave', 'Wren the tortoise, waving hello'],
  ['happy', 'Wren the tortoise, looking pleased'],
] as const)('pose %s is one labelled image', async (pose, label) => {
  await render(<HollisFigure pose={pose} name="Wren" />);
  expect(screen.getByRole('image', { name: label })).toBeOnTheScreen();
  expect(screen.queryByTestId('hollis-wave-leg') !== null).toBe(pose === 'wave');
});

test('SG-ONBOARD-017: under Reduce Motion he holds still; otherwise he breathes and waves', async () => {
  const loop = jest.spyOn(Animated, 'loop');
  const still = await render(
    <ThemeProvider pinned="daylight" reduceMotion>
      <HollisFigure pose="wave" name="Wren" />
    </ThemeProvider>,
  );
  expect(loop).not.toHaveBeenCalled();
  await still.unmount();
  await render(
    <ThemeProvider pinned="daylight" reduceMotion={false}>
      <HollisFigure pose="wave" name="Wren" />
    </ThemeProvider>,
  );
  // One loop for the breath, one for the sways.
  expect(loop).toHaveBeenCalledTimes(2);
  loop.mockRestore();
});
