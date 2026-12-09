/**
 * The bundled crisis card and lines (SPEC-008 SG-SAFE-002/003; SPEC-014 SG-CRS-001/008; SPEC-025 SG-NET-040).
 * Rendered with no DepsProvider at all: no network, DB, model, consent or entitlement is reachable.
 */
import { render, screen, userEvent } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';
import { expectNamedTargets } from '../../../__tests__/a11y';
import { CrisisCard, smsUrl } from './crisis-card';
import { CrisisLine } from './crisis-line';
import { DegradedCrisisLine } from './degraded-crisis-line';

let opened: string[] = [];
beforeEach(() => {
  opened = [];
  jest.spyOn(Linking, 'openURL').mockImplementation(async (url: string) => {
    opened.push(url);
    return Promise.resolve();
  });
});

test('SG-SAFE-002 SG-CRS-001 SG-NET-040: the card offers 988 call and text, HOME to 741741 and 911 with no app services', async () => {
  const user = userEvent.setup();
  await render(<CrisisCard />);
  for (const name of ['Call 988', 'Text 988', 'Text HOME to 741741', 'Call 911']) {
    await user.press(screen.getByRole('button', { name }));
  }
  const sms741741 = Platform.OS === 'ios' ? 'sms:741741&body=HOME' : 'sms:741741?body=HOME';
  expect(opened).toEqual(['tel:988', 'sms:988', sms741741, 'tel:911']);
  expect(screen.getByRole('button', { name: 'Call 911' }).props['accessibilityHint']).toBe(
    'For an emergency where someone is in danger right now',
  );
  expect(expectNamedTargets()).toBe(4);
});

test('SG-SAFE-002: a phone that cannot dial leaves the numbers on the card and does not crash', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no dialler'));
  await render(<CrisisCard />);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Call 988' }));
  expect(screen.getByText('Text HOME to 741741')).toBeOnTheScreen();
});

test('SG-SAFE-003: the root crisis line opens and closes the card in place', async () => {
  const user = userEvent.setup();
  await render(<CrisisLine />);
  const entry = screen.getByRole('button', { name: 'Need someone now? Call or text 988' });
  expect(entry.props['accessibilityState']).toMatchObject({ expanded: false });
  await user.press(entry);
  expect(screen.getByTestId('crisis-line-card')).toBeOnTheScreen();
  expectNamedTargets();
  await user.press(screen.getByRole('button', { name: 'Close crisis lines' }));
  expect(screen.queryByTestId('crisis-line-card')).toBeNull();
});

test('SG-CRS-008: the degraded-surface line names 988 and 741741 and dials or texts 988', async () => {
  const user = userEvent.setup();
  await render(<DegradedCrisisLine />);
  expect(
    screen.getByText("If you're struggling right now, call or text 988 or text HOME to 741741."),
  ).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Call 988' }));
  await user.press(screen.getByRole('button', { name: 'Text 988' }));
  expect(opened).toEqual(['tel:988', 'sms:988']);
  expectNamedTargets();
});

test('SG-CRS-001: sms links carry a prefilled body on both platforms', () => {
  expect(smsUrl('988')).toBe('sms:988');
  expect(smsUrl('741741', 'HOME')).toMatch(/^sms:741741[?&]body=HOME$/);
});
