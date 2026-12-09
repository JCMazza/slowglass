/**
 * Onboarding screens (SPEC-030 A1..A3; SPEC-014). Real SQLite behind the port, fake clock, stub age signal.
 * Each screen is checked for named controls with 44 pt targets.
 */
import '../../../../__tests__/design-system-mocks';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import type { SqlDriver } from '@slowglass/core';
import { createFakeClock } from '@slowglass/core/testing';
import { expectNamedTargets } from '../../../../__tests__/a11y';
import { openTestDb } from '../../../../__tests__/test-db';
import { testDeps, withDeps } from '../../../../__tests__/test-deps';
import type { AgeSignal, AgeSignalResult } from '../../../shared/lib/index';
import { t } from '../../../shared/i18n/index';
import { ONBOARDING_CONFIG } from '../model/onboarding-config';
import { cleanName } from './naming-screen';
import { OnboardingFlow } from './onboarding-flow';
import { useOnboardingStatus } from './use-onboarding-status';

const DEC_7_2026 = new Date(2026, 11, 7, 12).getTime();

function signal(...results: AgeSignalResult[]): AgeSignal & { calls: number } {
  const s = {
    calls: 0,
    request: async () => {
      const r = results[Math.min(s.calls, results.length - 1)] ?? { kind: 'none', reason: 'unsupported' };
      s.calls += 1;
      return r;
    },
  };
  return s;
}

async function rows(sql: SqlDriver, query: string): Promise<readonly Readonly<Record<string, unknown>>[]> {
  const r = await sql.all(query);
  return r.ok ? r.value : [];
}

/** One answer label per question, in order (all lean to the heron, letters "Short and plain"). */
const HERON = [
  'Up early, looking about',
  'Out walking somewhere',
  'Go outside',
  'Bright and cold',
  'Room to roam',
  'Short and plain',
] as const;

async function answerAll(user: ReturnType<typeof userEvent.setup>, labels: readonly string[]) {
  for (const label of labels) await user.press(await screen.findByRole('button', { name: label }));
}

async function toReading(user: ReturnType<typeof userEvent.setup>) {
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await user.press(await screen.findByRole('button', { name: 'I understand' }));
  await user.press(await screen.findByRole('button', { name: 'Keep everything on this phone' }));
  await user.press(await screen.findByRole('button', { name: "That's his name" }));
  await screen.findByTestId('onboarding-reading-morning');
}

async function setup(age: AgeSignal = signal({ kind: 'none', reason: 'unsupported' })) {
  const db = await openTestDb();
  const clock = createFakeClock(DEC_7_2026);
  const deps = testDeps({ sql: db.sql, clock, ageSignal: age });
  const onDone = jest.fn();
  const view = await render(<OnboardingFlow onDone={onDone} />, { wrapper: withDeps(deps) });
  return { db, deps, onDone, view, user: userEvent.setup() };
}

test('SG-ONBOARD-002 SG-ONBOARD-003 A1: the Door shows both prices, what stays free, and one action', async () => {
  await setup();
  await screen.findByTestId('onboarding-door');
  expect(screen.getByTestId('door-price-monthly')).toHaveTextContent(
    `${ONBOARDING_CONFIG.door.monthly} a month`,
  );
  expect(screen.getByTestId('door-price-yearly')).toHaveTextContent(
    `or ${ONBOARDING_CONFIG.door.yearly} a year`,
  );
  expect(screen.getByText(/Free to keep/)).toBeOnTheScreen();
  expect(screen.getByText('Hollis is an AI, not a person.')).toBeOnTheScreen();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.queryByText(/trial|% off|ends in|today only/i)).toBeNull();
  expect(expectNamedTargets()).toBe(1);
});

test('SG-ONBOARD-001 SG-ONBOARD-004 SG-ONBOARD-005 SG-ONBOARD-009 SG-AID-004: an adult walks every step and lands in the Pane', async () => {
  const { db, onDone, user, view } = await setup(signal({ kind: 'adult' }));
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await screen.findByTestId('onboarding-disclosure');
  // SG-AID-004: an AI, a program, not a person, not a doctor or therapist; not right for some young people.
  expect(
    screen.getByText(/computer program, not a person\. He is not a doctor or a therapist/),
  ).toBeOnTheScreen();
  expect(screen.getByText(/may not be right for some young people/)).toBeOnTheScreen();
  expectNamedTargets();
  await user.press(screen.getByRole('button', { name: 'I understand' }));
  await screen.findByTestId('onboarding-thinking');
  expectNamedTargets();
  // Restart mid-way: the next screen comes back (SG-ONBOARD-004).
  await view.unmount();
  const again = testDeps({
    sql: db.sql,
    clock: createFakeClock(DEC_7_2026),
    ageSignal: signal({ kind: 'adult' }),
  });
  await render(<OnboardingFlow onDone={onDone} />, { wrapper: withDeps(again) });
  await user.press(await screen.findByRole('button', { name: 'Keep everything on this phone' }));
  await screen.findByTestId('onboarding-naming');
  expectNamedTargets();
  await user.clear(screen.getByTestId('naming-field'));
  await user.type(screen.getByTestId('naming-field'), '  Wren  ');
  await user.press(screen.getByRole('button', { name: "That's his name" }));
  await screen.findByTestId('onboarding-reading-morning');
  expect(screen.getByText(/Wren would like to know you a little/)).toBeOnTheScreen();
  await answerAll(user, HERON);
  await screen.findByTestId('reading-card-heron');
  expectNamedTargets();
  await user.press(screen.getByRole('button', { name: 'Meet Wren' }));
  await screen.findByTestId('onboarding-meet');
  expect(screen.getByLabelText('Wren the tortoise, waving hello')).toBeOnTheScreen();
  expectNamedTargets();
  await user.press(screen.getByRole('button', { name: 'Carry on' }));
  await waitFor(() => {
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  expect(await rows(db.sql, "SELECT value_json AS v FROM setting WHERE key = 'hollis.name'")).toEqual([
    { v: '{"name":"Wren"}' },
  ]);
});

test('SG-CNS-002 SG-ONBOARD-007: a decision is stored once per recipient with its notice version', async () => {
  const { db, user } = await setup(signal({ kind: 'adult' }));
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await user.press(await screen.findByRole('button', { name: 'I understand' }));
  const grant = await screen.findByTestId('consent-grant');
  const decline = screen.getByTestId('consent-decline');
  // Equal prominence: same variant, same size (SG-CNS-002).
  expect(grant.props['style']).toEqual(decline.props['style']);
  await user.press(grant);
  await screen.findByTestId('onboarding-naming');
  const events = await rows(
    db.sql,
    'SELECT purpose, decision, surface, notice_version, policy_version FROM consent_event',
  );
  expect(events).toEqual([
    expect.objectContaining({
      purpose: 'ai.cloud',
      decision: 'granted',
      surface: 'onboarding',
      policy_version: '0.1.0',
    }),
  ]);
  expect(String(events[0]?.['notice_version'])).toMatch(/^[0-9a-f]{64}$/);
});

test('SG-CNS-003 A3: leaving the consent screen without choosing stores no consent', async () => {
  const { db, user, view } = await setup(signal({ kind: 'adult' }));
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await user.press(await screen.findByRole('button', { name: 'I understand' }));
  await screen.findByTestId('onboarding-thinking');
  await view.unmount();
  expect(await rows(db.sql, 'SELECT * FROM consent_event')).toEqual([]);
});

test('SG-AGE-002 SG-AGE-003 SG-AGE-004 A2: under 18 by date of birth closes the door kindly and stores only the outcome', async () => {
  const { db, user } = await setup();
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await screen.findByTestId('onboarding-age-year');
  expectNamedTargets();
  await user.type(screen.getByTestId('age-year'), '2010');
  await user.press(screen.getByRole('button', { name: 'Next' }));
  await screen.findByTestId('onboarding-age-month');
  expectNamedTargets();
  await user.press(screen.getByRole('button', { name: 'March' }));
  await screen.findByTestId('onboarding-closed');
  expect(screen.getByTestId('closed-crisis-card')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Check my age again' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Email us about a mistake' })).toBeOnTheScreen();
  expectNamedTargets();
  const stored = await rows(db.sql, "SELECT v FROM privacy_state WHERE k = 'age.gate'");
  expect(stored).toHaveLength(1);
  expect(JSON.parse(String(stored[0]?.['v']))).toEqual({
    gate: 'blocked',
    source: 'dob',
    checkedAt: DEC_7_2026,
  });
  const everything = JSON.stringify([
    ...(await rows(db.sql, 'SELECT * FROM setting')),
    ...(await rows(db.sql, 'SELECT * FROM privacy_state')),
  ]);
  expect(everything).not.toMatch(/2010|March|"month"|"year"/);
});

test('SG-AGE-003: a year that is not four digits asks again in plain words', async () => {
  const { user } = await setup();
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await user.type(await screen.findByTestId('age-year'), '84');
  await user.press(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('Enter a four-digit year, like 1984.')).toBeOnTheScreen();
});

test('SG-ONBOARD-008 SG-AGE-005: "Check my age again" lifts the block only on an adult signal', async () => {
  const age = signal({ kind: 'minor' }, { kind: 'none', reason: 'not-shared' }, { kind: 'adult' });
  const { user } = await setup(age);
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await screen.findByTestId('onboarding-closed');
  await user.press(screen.getByRole('button', { name: 'Check my age again' }));
  expect(await screen.findByTestId('age-recheck-none')).toBeOnTheScreen();
  expect(screen.getByTestId('onboarding-closed')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Check my age again' }));
  expect(await screen.findByTestId('onboarding-disclosure')).toBeOnTheScreen();
  expect(age.calls).toBe(3);
});

test('SG-ONBOARD-005: an empty name keeps Hollis', async () => {
  const { db, user } = await setup(signal({ kind: 'adult' }));
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await user.press(await screen.findByRole('button', { name: 'I understand' }));
  await user.press(await screen.findByRole('button', { name: 'Keep everything on this phone' }));
  await user.press(await screen.findByRole('button', { name: "That's his name" }));
  await screen.findByTestId('onboarding-reading-morning');
  expect(await rows(db.sql, "SELECT value_json AS v FROM setting WHERE key = 'hollis.name'")).toEqual([
    { v: '{"name":"Hollis"}' },
  ]);
});

test('SG-ONBOARD-005: a name is trimmed to at most 24 characters; blank keeps the current name', () => {
  expect(cleanName('  Wren  ', 'Hollis')).toBe('Wren');
  expect(cleanName('   ', 'Hollis')).toBe('Hollis');
  expect(cleanName('A'.repeat(30), 'Hollis')).toBe('A'.repeat(24));
  expect(cleanName(`${'B'.repeat(23)}   C`, 'Hollis')).toBe('B'.repeat(23));
});

function StatusProbe() {
  const s = useOnboardingStatus();
  return <Text testID="status">{s.status}</Text>;
}

test('SG-AGE-009: a blocked gate keeps onboarding unfinished, so the Pane (and any cloud call) stays out of reach', async () => {
  const { db, user } = await setup(signal({ kind: 'minor' }));
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await screen.findByTestId('onboarding-closed');
  // Even a step row saying "done" does not open the Pane while the gate is blocked.
  await db.sql.run("UPDATE setting SET value_json = ? WHERE key = 'onboarding'", [
    JSON.stringify({ step: 'done' }),
  ]);
  await render(<StatusProbe />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await waitFor(() => {
    expect(screen.getByTestId('status')).toHaveTextContent('needed');
  });
});

test('SG-ONBOARD-010 SG-AGE-004: a blocked gate whose step was not saved reopens on the closed screen, not the age question', async () => {
  const { db, user, view } = await setup();
  await user.press(await screen.findByRole('button', { name: 'Come in' }));
  await user.type(await screen.findByTestId('age-year'), '2010');
  await user.press(screen.getByRole('button', { name: 'Next' }));
  await user.press(await screen.findByRole('button', { name: 'March' }));
  await screen.findByTestId('onboarding-closed');
  // The gate was written but the step write after it was lost (a failed write, or the app killed between).
  await db.sql.run("UPDATE setting SET value_json = ? WHERE key = 'onboarding'", [
    JSON.stringify({ step: 'age' }),
  ]);
  await view.unmount();
  const deps = testDeps({ sql: db.sql, clock: createFakeClock(DEC_7_2026) });
  await render(<OnboardingFlow onDone={jest.fn()} />, { wrapper: withDeps(deps) });
  expect(await screen.findByTestId('onboarding-closed')).toBeOnTheScreen();
  expect(screen.queryByTestId('age-year')).toBeNull();
  expect(screen.getByTestId('closed-crisis-card')).toBeOnTheScreen();
});

test('SG-ONBOARD-010 SG-AGE-009: a step row past the age question with no gate record goes back to the age question', async () => {
  const { db, view } = await setup();
  await screen.findByTestId('onboarding-door');
  await view.unmount();
  await db.sql.run(
    "INSERT INTO setting (key, value_json, updated_at) VALUES ('onboarding', ?, 0) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json",
    [JSON.stringify({ step: 'done' })],
  );
  await render(<StatusProbe />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await waitFor(() => {
    expect(screen.getByTestId('status')).toHaveTextContent('needed');
  });
});

test('SG-ONBOARD-012 SG-ONBOARD-013 A2: each answer is stored at once; a restart opens the first unanswered question', async () => {
  const { db, user, view } = await setup(signal({ kind: 'adult' }));
  await toReading(user);
  expectNamedTargets();
  expect(screen.getByRole('progressbar', { name: 'Your shell, filling in as you answer' })).toBeOnTheScreen();
  await answerAll(user, HERON.slice(0, 3));
  await screen.findByTestId('onboarding-reading-weather');
  expect(await rows(db.sql, "SELECT value_json AS v FROM setting WHERE key = 'reading'")).toEqual([
    { v: '{"answers":{"morning":"early","afternoon":"walk","sideways":"outside"}}' },
  ]);
  // No numerals on screen: progress is the shell only.
  expect(screen.queryByText(/[0-9]/)).toBeNull();
  await view.unmount();
  await render(<OnboardingFlow onDone={jest.fn()} />, {
    wrapper: withDeps(testDeps({ sql: db.sql, clock: createFakeClock(DEC_7_2026) })),
  });
  expect(await screen.findByTestId('onboarding-reading-weather')).toBeOnTheScreen();
  // Back shows the earlier question with the stored pick marked.
  await user.press(screen.getByRole('button', { name: 'Back' }));
  await screen.findByTestId('onboarding-reading-sideways');
  expect(screen.getByRole('button', { name: 'Go outside' })).toBeSelected();
});

test('SG-ONBOARD-014 SG-ONBOARD-016 A1 A3: the card reads from the answers, then Meet hands over', async () => {
  const { db, onDone, user } = await setup(signal({ kind: 'adult' }));
  await toReading(user);
  await answerAll(user, [
    'Slow to warm up',
    'Under a blanket with a book',
    'Talk it through with someone',
    'Fog',
    'Company',
    'Long, with detail',
  ]);
  await screen.findByTestId('reading-card-lamp');
  expect(screen.getByText('A lamp-lighter')).toBeOnTheScreen();
  // Every line about the person restates something they picked.
  expect(screen.getByTestId('card-note-morning')).toHaveTextContent('Slow to warm up in the mornings.');
  expect(screen.getByTestId('card-note-afternoon')).toHaveTextContent(
    'A free afternoon finds you under a blanket, reading.',
  );
  expect(screen.getByTestId('card-also')).toHaveTextContent('With a bit of kettle-on in you.');
  expect(screen.getByTestId('card-letters')).toHaveTextContent('Letters: long, with detail.');
  expect(screen.getByText(/Kept on this phone/)).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Meet Hollis' }));
  await screen.findByTestId('onboarding-meet');
  expect(screen.getByLabelText('Hollis is an AI')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Carry on' }));
  await waitFor(() => {
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  expect(await rows(db.sql, "SELECT value_json AS v FROM setting WHERE key = 'onboarding'")).toEqual([
    { v: '{"step":"done"}' },
  ]);
});

test('SG-ONBOARD-012: a saved card step without a full reading reopens the reading; a legacy Sitting step does too', async () => {
  const { db, user, view } = await setup(signal({ kind: 'adult' }));
  await toReading(user);
  await view.unmount();
  for (const step of ['card', 'sitting']) {
    await db.sql.run("UPDATE setting SET value_json = ? WHERE key = 'onboarding'", [
      JSON.stringify({ step }),
    ]);
    const again = await render(<OnboardingFlow onDone={jest.fn()} />, {
      wrapper: withDeps(testDeps({ sql: db.sql, clock: createFakeClock(DEC_7_2026) })),
    });
    expect(await screen.findByTestId('onboarding-reading-morning')).toBeOnTheScreen();
    await again.unmount();
  }
});

test('SG-ERR-025 SG-ONBOARD-012: a failed answer write keeps the person on the question with their pick marked', async () => {
  const { db, user } = await setup(signal({ kind: 'adult' }));
  await toReading(user);
  await db.sql.run('DROP TABLE setting');
  await user.press(screen.getByRole('button', { name: 'Slow to warm up' }));
  expect(await screen.findByText(t('errors.UNK-03.body'))).toBeOnTheScreen();
  expect(screen.getByTestId('onboarding-reading-morning')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Slow to warm up' })).toBeSelected();
});
