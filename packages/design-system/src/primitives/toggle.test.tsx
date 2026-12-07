import { useState } from 'react';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { meetsTarget } from '../testing/a11y';
import { ThemeProvider } from '../theme/theme-provider';
import { Toggle } from './toggle';

function Controlled({ onChange }: { readonly onChange: (v: boolean) => void }) {
  const [on, setOn] = useState(false);
  return (
    <Toggle
      label="Lamplight"
      description="Follows the phone"
      value={on}
      onValueChange={(v) => {
        setOn(v);
        onChange(v);
      }}
    />
  );
}

test('SG-UI-019 SG-UI-014 SG-UI-015 the Toggle is a named switch with its checked state and a 44 pt row', async () => {
  const onChange = jest.fn();
  await render(<Controlled onChange={onChange} />);
  const toggle = screen.getByRole('switch', { name: 'Lamplight, Follows the phone' });
  expect(toggle).not.toBeChecked();
  expect(meetsTarget(toggle, { fullWidth: true })).toBe(true);
  await userEvent.setup().press(toggle);
  expect(onChange).toHaveBeenLastCalledWith(true);
  expect(screen.getByRole('switch', { name: 'Lamplight, Follows the phone' })).toBeChecked();
});

test('SG-UI-016 a disabled Toggle reports it and ignores presses', async () => {
  const onValueChange = jest.fn();
  await render(<Toggle label="Sound" value={false} disabled onValueChange={onValueChange} />);
  const toggle = screen.getByRole('switch', { name: 'Sound' });
  await userEvent.setup().press(toggle);
  expect(onValueChange).not.toHaveBeenCalled();
  expect(toggle).toBeDisabled();
});

test('SG-UI-007 the thumb settles with a clamped critically damped spring', async () => {
  const spring = jest.spyOn(Animated, 'spring');
  await render(
    <ThemeProvider reduceMotion={false}>
      <Toggle label="Sound" value onValueChange={jest.fn()} />
    </ThemeProvider>,
  );
  const cfg = spring.mock.calls.at(-1)?.[1] as unknown as Record<string, number | boolean>;
  expect(cfg['overshootClamping']).toBe(true);
  expect(Number(cfg['damping']) ** 2).toBeGreaterThanOrEqual(4 * Number(cfg['stiffness']) - 1e-6);
  spring.mockRestore();
});

test('SG-UI-008 under Reduce Motion the thumb does not slide; it fades in for at most 200 ms', async () => {
  const spring = jest.spyOn(Animated, 'spring');
  const timing = jest.spyOn(Animated, 'timing');
  await render(
    <ThemeProvider reduceMotion>
      <Toggle label="Sound" value onValueChange={jest.fn()} />
    </ThemeProvider>,
  );
  await act(async () => undefined);
  expect(spring).not.toHaveBeenCalled();
  const durations = timing.mock.calls.map((c) => (c[1] as { duration?: number }).duration ?? 0);
  expect(durations.length).toBeGreaterThan(0);
  expect(Math.max(...durations)).toBeLessThanOrEqual(200);
  spring.mockRestore();
  timing.mockRestore();
});
