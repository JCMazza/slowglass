import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';
import { ThemeProvider } from '../theme/theme-provider';
import { Text } from './text';
import { Sheet } from './sheet';

function open(onClose: () => void, reduceMotion = false) {
  return render(
    <ThemeProvider reduceMotion={reduceMotion}>
      <Sheet visible title="Why that?" closeLabel="Close" onClose={onClose} testID="sheet">
        <Text>Because you mentioned it on Tuesday.</Text>
      </Sheet>
    </ThemeProvider>,
  );
}

test('SG-UI-020 the close button, the scrim and Android back all call onClose', async () => {
  const onClose = jest.fn();
  await open(onClose);
  expect(screen.getByRole('header', { name: 'Why that?' })).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Close' }));
  await fireEvent.press(screen.getByTestId('sheet-scrim', { includeHiddenElements: true }));
  await fireEvent(screen.getByTestId('sheet-modal'), 'requestClose');
  expect(onClose).toHaveBeenCalledTimes(3);
});

test('SG-UI-014 the scrim adds no second "Close" for screen readers', async () => {
  await open(jest.fn());
  expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(1);
});

test('SG-ERR-030 opening the sheet moves screen-reader focus to its title', async () => {
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined);
  await open(jest.fn());
  expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
  focus.mockRestore();
});

test('SG-UI-008 under Reduce Motion the sheet fades in ≤ 200 ms and does not slide', async () => {
  const spring = jest.spyOn(Animated, 'spring');
  const timing = jest.spyOn(Animated, 'timing');
  await open(jest.fn(), true);
  expect(spring).not.toHaveBeenCalled();
  expect((timing.mock.calls[0]?.[1] as { duration: number }).duration).toBeLessThanOrEqual(200);
  spring.mockRestore();
  timing.mockRestore();
});

test('a hidden sheet renders nothing', async () => {
  await render(
    <Sheet visible={false} title="Hidden" closeLabel="Close" onClose={jest.fn()}>
      <Text>x</Text>
    </Sheet>,
  );
  expect(screen.queryByText('Hidden')).toBeNull();
});
