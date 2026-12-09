/** Letter status labels (SPEC-025 §6.7.6; SPEC-030 SG-CHAT-001): words, never colour alone. */
import '../../../../__tests__/design-system-mocks';
import { render, screen } from '@testing-library/react-native';
import { TURN_STATE_NAMES } from '@slowglass/contracts';
import { statusLabel, LetterView } from './letter-view';

test('SG-NET-001 SG-ERR-028: every turn state maps to Sending, In the post or Sent', () => {
  for (const s of TURN_STATE_NAMES)
    expect(['status.sending', 'status.inThePost', 'status.sent']).toContain(statusLabel(s));
  expect(statusLabel('queued')).toBe('status.sending');
  expect(statusLabel('waiting-for-network')).toBe('status.inThePost');
  expect(statusLabel('failed')).toBe('status.inThePost');
  expect(statusLabel(null)).toBe('status.sent');
});

test('SG-CHAT-001: a letter is full-width prose with its writer and a spoken status', async () => {
  await render(
    <LetterView
      name="Hollis"
      letter={{
        uid: 'u1',
        role: 'user',
        body: 'Dear Hollis',
        createdAt: 0,
        turn: 'waiting-for-network',
        priority: 'normal',
      }}
    />,
  );
  expect(screen.getByText('Dear Hollis')).toBeOnTheScreen();
  expect(screen.getByText('You')).toBeOnTheScreen();
  expect(screen.getByLabelText('In the post')).toBeOnTheScreen();
});
