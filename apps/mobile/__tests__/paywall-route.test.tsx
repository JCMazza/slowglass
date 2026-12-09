/** SPEC-033 §6.2: the /paywall route asks through AppDeps and hands over to home (`/`). */
import './design-system-mocks';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { ok } from '@slowglass/core';
import Paywall from '../app/(paywall)/paywall';
import { openTestDb } from './test-db';
import { testDeps, withDeps } from './test-deps';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));

test('SG-NOTIFY-002: answering the write ask opens home', async () => {
  const db = await openTestDb();
  const ask = jest.fn(async () => ok('granted' as const));
  await render(<Paywall />, { wrapper: withDeps(testDeps({ sql: db.sql, askNotifyPermission: ask })) });
  const user = userEvent.setup();
  const preview = await screen.findByRole('button', { name: 'Start the 7-day preview' });
  await waitFor(() => {
    expect(preview).toBeEnabled();
  });
  await user.press(preview);
  await user.press(await screen.findByRole('button', { name: 'Yes, let me know' }));
  await waitFor(() => {
    expect(mockReplace).toHaveBeenCalledWith('/');
  });
  expect(ask).toHaveBeenCalledTimes(1);
});
