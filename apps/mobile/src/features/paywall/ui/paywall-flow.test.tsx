/**
 * SPEC-033 paywall and write ask. Real SQLite behind the port, fake clock, a fake phone prompt on AppDeps.
 * The crisis line is rendered beside the flow exactly as the root layout does (outside every boundary).
 */
import '../../../../__tests__/design-system-mocks';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { err, ok, type SqlDriver } from '@slowglass/core';
import { createFakeClock } from '@slowglass/core/testing';
import { expectNamedTargets } from '../../../../__tests__/a11y';
import { openTestDb } from '../../../../__tests__/test-db';
import { testDeps, withDeps } from '../../../../__tests__/test-deps';
import type { AppDeps } from '../../../shared/lib/index';
import { CrisisLine } from '../../../shared/ui/index';
import { createPaywallStore } from '../data/paywall-store';
import { PaywallFlow } from './paywall-flow';

const DEC_9_2026 = new Date(2026, 11, 9, 20).getTime();
const CRISIS = 'Need someone now? Call or text 988';
const PREVIEW = 'Start the 7-day preview';

type Ask = NonNullable<AppDeps['askNotifyPermission']>;

/** The stored JSON text of a setting row (compared against JSON.stringify of the expected value). */
async function setting(sql: SqlDriver, key: string): Promise<string | null> {
  const r = await sql.first('SELECT value_json AS v FROM setting WHERE key = ?', [key]);
  return r.ok && r.value !== null ? String(r.value['v']) : null;
}
const json = (v: unknown): string => JSON.stringify(v);

async function setup(ask: Ask = jest.fn(async () => ok('granted' as const))) {
  const db = await openTestDb();
  const clock = createFakeClock(DEC_9_2026);
  const deps = testDeps({ sql: db.sql, clock, askNotifyPermission: ask });
  const onDone = jest.fn();
  await render(
    <>
      <PaywallFlow onDone={onDone} />
      <CrisisLine />
    </>,
    { wrapper: withDeps(deps) },
  );
  await screen.findByTestId('paywall-plate');
  // The actions wait for the DB to open, so a first tap is never dropped.
  await waitFor(() => {
    expect(screen.getByRole('button', { name: PREVIEW })).toBeEnabled();
  });
  return { db, clock, deps, onDone, ask, user: userEvent.setup() };
}

const realFetch = globalThis.fetch;
let fetchSpy: jest.Mock;
beforeEach(() => {
  fetchSpy = jest.fn(() => Promise.reject(new TypeError('offline')));
  globalThis.fetch = fetchSpy;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('SG-BILL-001 SG-BILL-002 SG-BILL-003 A1: two equal plans, nothing selected, cancel and free copy, crisis line', async () => {
  await setup();
  const monthly = screen.getByTestId('paywall-plan-monthly');
  const yearly = screen.getByTestId('paywall-plan-yearly');
  expect(StyleSheet.flatten(monthly.props['style'])).toEqual(StyleSheet.flatten(yearly.props['style']));
  for (const plan of [monthly, yearly]) {
    expect(plan).not.toBeSelected();
    expect(plan.props['accessibilityState']).toMatchObject({ selected: false });
  }
  expect(screen.getByText('$9.99 a month')).toBeOnTheScreen();
  expect(screen.getByText('$79.99 a year')).toBeOnTheScreen();
  expect(screen.getByText('About $6.67 a month, billed once a year')).toBeOnTheScreen();
  expect(screen.getByTestId('paywall-cancel')).toHaveTextContent(/Cancel any time from Settings/);
  expect(screen.getByTestId('paywall-free')).toHaveTextContent(/everything he remembers, crisis help/);
  expect(screen.getByTestId('paywall-preview-note')).toHaveTextContent(/No card/);
  expect(screen.getByRole('button', { name: CRISIS })).toBeOnTheScreen();
  // Gentle-play: no trial pressure, countdown, discount or "best value" nudge.
  expect(screen.queryByText(/trial|% off|ends in|today only|best value|save \d/i)).toBeNull();
  expectNamedTargets();
});

test('SG-BILL-004 SG-BILL-007 A2: offline, the preview starts on the phone and the write ask opens', async () => {
  const { db, user } = await setup();
  await user.press(screen.getByRole('button', { name: PREVIEW }));
  await screen.findByTestId('paywall-write');
  expect(await setting(db.sql, 'paywall.preview')).toBe(json({ startedAt: DEC_9_2026 }));
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: CRISIS })).toBeOnTheScreen();
});

test('SG-BILL-005 A3: a plan tap says payments open later and starts the same preview', async () => {
  const { db, user } = await setup();
  await user.press(screen.getByTestId('paywall-plan-yearly'));
  await screen.findByTestId('paywall-store-note');
  expect(screen.getByText('Payments open with the store release')).toBeOnTheScreen();
  expect(await setting(db.sql, 'paywall.preview')).toBe(json({ startedAt: DEC_9_2026 }));
  expect(screen.getByTestId('paywall-plan-monthly')).toBeDisabled();
  await user.press(screen.getByRole('button', { name: 'Carry on' }));
  await screen.findByTestId('paywall-write');
  expect(fetchSpy).not.toHaveBeenCalled();
});

test('SG-BILL-008 P2: starting a preview again keeps the first start time', async () => {
  const db = await openTestDb();
  const clock = createFakeClock(DEC_9_2026);
  const store = createPaywallStore(db.sql, clock);
  for (let day = 0; day < 5; day += 1) {
    expect((await store.startPreview()).ok).toBe(true);
    clock.advance(86_400_000);
  }
  expect(await setting(db.sql, 'paywall.preview')).toBe(json({ startedAt: DEC_9_2026 }));
});

test('SG-BILL-006: if the DB cannot open, the preview still opens the write ask and the real code is logged', async () => {
  const deps = testDeps({
    clock: createFakeClock(DEC_9_2026),
    openDb: async () => err({ kind: 'storage', code: 'CipherUnavailable' }),
  });
  await render(<PaywallFlow onDone={jest.fn()} />, { wrapper: withDeps(deps) });
  await waitFor(() => {
    expect(screen.getByRole('button', { name: PREVIEW })).toBeEnabled();
  });
  await userEvent.setup().press(screen.getByRole('button', { name: PREVIEW }));
  await screen.findByTestId('paywall-write');
  expect(deps.logger.error).toHaveBeenCalledWith({ kind: 'storage', code: 'CipherUnavailable' });
});

test('SG-BILL-006: a rejected write is logged by code and the person carries on', async () => {
  const db = await openTestDb();
  const failing: SqlDriver = {
    ...db.sql,
    run: async () => err({ kind: 'storage', code: 'DiskFull' }),
  };
  const deps = testDeps({ sql: failing, clock: createFakeClock(DEC_9_2026) });
  await render(<PaywallFlow onDone={jest.fn()} />, { wrapper: withDeps(deps) });
  await waitFor(() => {
    expect(screen.getByRole('button', { name: PREVIEW })).toBeEnabled();
  });
  await userEvent.setup().press(screen.getByRole('button', { name: PREVIEW }));
  await screen.findByTestId('paywall-write');
  expect(deps.logger.error).toHaveBeenCalledWith({ kind: 'storage', code: 'DiskFull' });
});

test('SG-NOTIFY-001 SG-NOTIFY-003 A4: a sample note first; "Not now" skips the phone prompt and goes home', async () => {
  const { db, onDone, ask, user } = await setup();
  await user.press(screen.getByRole('button', { name: PREVIEW }));
  await screen.findByTestId('paywall-write');
  expect(screen.getByText('Hollis would like to write to you')).toBeOnTheScreen();
  expect(screen.getByTestId('write-sample')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: CRISIS })).toBeOnTheScreen();
  expectNamedTargets();
  await user.press(screen.getByRole('button', { name: 'Not now' }));
  await waitFor(() => {
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  expect(ask).not.toHaveBeenCalled();
  expect(await setting(db.sql, 'notify.ask')).toBe(json({ choice: 'not-now', at: DEC_9_2026 }));
});

test('SG-NOTIFY-002 A5: "Yes" asks the phone once, stores its answer and goes home', async () => {
  const ask = jest.fn(async () => ok('refused' as const));
  const { db, onDone, user } = await setup(ask);
  await user.press(screen.getByRole('button', { name: PREVIEW }));
  await user.press(await screen.findByRole('button', { name: 'Yes, let me know' }));
  await waitFor(() => {
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  expect(ask).toHaveBeenCalledTimes(1);
  expect(await setting(db.sql, 'notify.ask')).toBe(json({ choice: 'refused', at: DEC_9_2026 }));
});

test('SG-NOTIFY-002: a phone prompt that cannot run is stored as unavailable, logged, and home opens', async () => {
  const ask = jest.fn(async () => err({ kind: 'platform', code: 'NativeModuleMissing' } as const));
  const { db, deps, onDone, user } = await setup(ask);
  await user.press(screen.getByRole('button', { name: PREVIEW }));
  await user.press(await screen.findByRole('button', { name: 'Yes, let me know' }));
  await waitFor(() => {
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  expect(deps.logger.error).toHaveBeenCalledWith({ kind: 'platform', code: 'NativeModuleMissing' });
  expect(await setting(db.sql, 'notify.ask')).toBe(json({ choice: 'unavailable', at: DEC_9_2026 }));
});

test('the copy uses the name the person gave Hollis', async () => {
  const db = await openTestDb();
  await db.sql.run('INSERT INTO setting (key, value_json, updated_at) VALUES (?, ?, ?)', [
    'hollis.name',
    '{"name":"Wren"}',
    DEC_9_2026,
  ]);
  const deps = testDeps({ sql: db.sql, clock: createFakeClock(DEC_9_2026) });
  await render(<PaywallFlow onDone={jest.fn()} />, { wrapper: withDeps(deps) });
  expect(await screen.findByText('Wren is ready. First, the plain part.')).toBeOnTheScreen();
});
