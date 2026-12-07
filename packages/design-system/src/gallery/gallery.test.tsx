import { render, screen, userEvent } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';
import { meetsTarget } from '../testing/a11y';
import { COLORS } from '../tokens/colors';
import {
  ArtTokens,
  ButtonsSection,
  ColorTokens,
  ControlsSection,
  GalleryFrame,
  IconSheet,
  SheetSection,
  ShapeTokens,
  SurfacesSection,
  TypeSpecimen,
} from './index';

function Everything({ lamplight }: { readonly lamplight: boolean }) {
  return (
    <GalleryFrame title="Gallery" initialLamplight={lamplight} testID="frame">
      <ColorTokens />
      <ShapeTokens />
      <ArtTokens />
      <TypeSpecimen />
      <IconSheet />
      <ButtonsSection />
      <SurfacesSection />
      <ControlsSection />
      <SheetSection />
    </GalleryFrame>
  );
}

const ground = (): string | undefined =>
  (StyleSheet.flatten(screen.getByTestId('frame').props['style'] as never) as ViewStyle | undefined)
    ?.backgroundColor as string | undefined;

describe.each([false, true])('lamplight=%s', (lamplight) => {
  test('SG-UI-014 SG-UI-015 every control in the gallery is named and meets the 44 pt target', async () => {
    await render(<Everything lamplight={lamplight} />);
    const controls = [...screen.getAllByRole('button'), ...screen.getAllByRole('switch')];
    expect(controls.length).toBeGreaterThan(15);
    for (const c of controls) {
      const name = c.props['accessibilityLabel'] as unknown;
      expect(typeof name === 'string' && name.length > 0).toBe(true);
      expect(meetsTarget(c, { fullWidth: true })).toBe(true);
    }
  });
});

test('SG-UI-009 SG-UI-010 the gallery switches themes in place', async () => {
  await render(<Everything lamplight={false} />);
  expect(ground()).toBe(COLORS.daylight.surface.ground);
  await userEvent.setup().press(screen.getByRole('switch', { name: 'Lamplight' }));
  expect(ground()).toBe(COLORS.lamplight.surface.ground);
});

test('the gallery opens and closes its sheet, and buttons respond', async () => {
  await render(<Everything lamplight />);
  const user = userEvent.setup();
  await user.press(screen.getByRole('button', { name: 'Send letter' }));
  expect(screen.getByTestId('gallery-presses')).toHaveTextContent('Presses: 1');
  await user.press(screen.getByRole('button', { name: 'Open a sheet' }));
  expect(screen.getByRole('header', { name: 'Why that?' })).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Thank you' }));
  expect(screen.queryByRole('header', { name: 'Why that?' })).toBeNull();
});
