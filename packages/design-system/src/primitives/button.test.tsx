import { render, screen, userEvent } from '@testing-library/react-native';
import { meetsTarget } from '../testing/a11y';
import { ThemeProvider } from '../theme/theme-provider';
import { THEME_NAMES } from '../tokens/colors';
import { Button, BUTTON_VARIANTS, IconButton } from './button';
import { ListRow } from './list-row';
import { Divider, Pane } from './pane';

describe.each(THEME_NAMES)('%s', (theme) => {
  test.each(BUTTON_VARIANTS)(
    'SG-UI-014 SG-UI-015 a %s Button is a named button with a 44 pt target',
    async (variant) => {
      const onPress = jest.fn();
      await render(
        <ThemeProvider pinned={theme}>
          <Button label="Send letter" variant={variant} icon="send" onPress={onPress} hint="Posts it" />
        </ThemeProvider>,
      );
      const button = screen.getByRole('button', { name: 'Send letter' });
      expect(meetsTarget(button)).toBe(true);
      expect(button.props['accessibilityHint']).toBe('Posts it');
      await userEvent.setup().press(button);
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
});

test('SG-UI-016 a disabled or busy Button reports its state and ignores presses', async () => {
  const onPress = jest.fn();
  await render(
    <>
      <Button label="Disabled" disabled onPress={onPress} />
      <Button label="Busy" busy onPress={onPress} />
    </>,
  );
  const user = userEvent.setup();
  const disabled = screen.getByRole('button', { name: 'Disabled' });
  const busy = screen.getByRole('button', { name: 'Busy' });
  await user.press(disabled);
  await user.press(busy);
  expect(onPress).not.toHaveBeenCalled();
  expect(disabled).toBeDisabled();
  expect(busy).toBeBusy();
});

test('SG-UI-014 SG-UI-015 an IconButton is named by its label, not its glyph, and is 44 × 44', async () => {
  const onPress = jest.fn();
  await render(<IconButton icon="close" label="Close" onPress={onPress} />);
  const button = screen.getByRole('button', { name: 'Close' });
  expect(meetsTarget(button)).toBe(true);
  await userEvent.setup().press(button);
  expect(onPress).toHaveBeenCalled();
  await render(<IconButton icon="close" label="Close" disabled onPress={onPress} />);
  expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
});

test('SG-UI-014 SG-UI-015 a pressable ListRow is one button named by title and detail', async () => {
  const onPress = jest.fn();
  await render(<ListRow title="Lamplight" detail="Follows the phone" icon="lamp" onPress={onPress} />);
  const row = screen.getByRole('button', { name: 'Lamplight, Follows the phone' });
  expect(meetsTarget(row, { fullWidth: true })).toBe(true);
  await userEvent.setup().press(row);
  expect(onPress).toHaveBeenCalled();
});

test('a static ListRow reads as one group and a disabled one ignores presses', async () => {
  const onPress = jest.fn();
  await render(
    <>
      <ListRow title="Version" detail="0.0.1" testID="static" />
      <ListRow title="Export" disabled onPress={onPress} />
    </>,
  );
  expect(screen.getByTestId('static').props['accessibilityLabel']).toBe('Version, 0.0.1');
  const row = screen.getByRole('button', { name: 'Export' });
  await userEvent.setup().press(row);
  expect(onPress).not.toHaveBeenCalled();
  expect(row).toBeDisabled();
});

test('SG-UI-006 a Pane can be read as one named group; a Divider is hidden from screen readers', async () => {
  await render(
    <Pane elevation="raised" accessibilityLabel="A letter from Hollis" testID="pane">
      <Divider testID="rule" tone="brass" />
    </Pane>,
  );
  expect(screen.getByTestId('pane').props['accessibilityLabel']).toBe('A letter from Hollis');
  expect(screen.getByTestId('rule', { includeHiddenElements: true }).props['importantForAccessibility']).toBe(
    'no-hide-descendants',
  );
});
