/**
 * The Pane (SPEC-030 A4..A6; SG-CHAT-001..006). Real SQLite behind the port, a fake reach, and providers that
 * record what they were asked: no network and no spend.
 */
import '../../../../__tests__/design-system-mocks';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ModelEvent, ModelProvider, Reach, ReachKind, SqlDriver } from '@slowglass/core';
import { ProviderKind } from '@slowglass/contracts';
import {
  createFakeClock,
  createFakeIdGen,
  createSeededRandom,
  FIXTURE_MODEL_KEY,
} from '@slowglass/core/testing';
import { expectNamedTargets } from '../../../../__tests__/a11y';
import { openTestDb, reopen, type TestDb } from '../../../../__tests__/test-db';
import { testDeps, withDeps } from '../../../../__tests__/test-deps';
import type { AppDeps } from '../../../shared/lib/index';
import { createChatStore } from '../data/chat-store';
import { PaneScreen } from './pane-screen';

const FINISH: ModelEvent = {
  type: 'finish',
  reason: 'stop',
  servedBy: { modelKey: FIXTURE_MODEL_KEY, serverFallback: false },
};

function fakeReach(kind: Exclude<ReachKind, 'online'> | 'online') {
  let r: Reach = kind === 'online' ? { kind, slow: false } : { kind };
  const subs = new Set<(r: Reach) => void>();
  return {
    current: () => r,
    subscribe: (fn: (r: Reach) => void) => {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    probe: async () => r,
    reportOutcome: () => undefined,
    goOnline: () => {
      r = { kind: 'online', slow: false };
      for (const fn of subs) fn(r);
    },
  };
}

/** Replies "Thank you for writing." and records, per call, what `probe` saw at the moment of the call. */
function recordingModel(probe: () => boolean = () => false): {
  model: NonNullable<AppDeps['chat']>;
  calls: boolean[];
} {
  const calls: boolean[] = [];
  const provider: ModelProvider = {
    kind: ProviderKind.parse('fixture'),
    capabilities: () => undefined,
    stream: () => {
      calls.push(probe());
      return (async function* () {
        await Promise.resolve();
        yield { type: 'text_delta', text: 'Thank you for writing.' };
        yield FINISH;
      })();
    },
  };
  return { model: { provider, modelKey: FIXTURE_MODEL_KEY }, calls };
}

async function outbox(sql: SqlDriver) {
  const r = await sql.all('SELECT priority, turn_state FROM outbox');
  return r.ok ? r.value : [];
}

async function setup(db: TestDb, reach: ReturnType<typeof fakeReach>, overrides: Partial<AppDeps> = {}) {
  const deps = testDeps({ sql: db.sql, clock: createFakeClock(), connectivity: reach, ...overrides });
  const view = await render(<PaneScreen name="Hollis" recipient="Anthropic, PBC" />, {
    wrapper: withDeps(deps),
  });
  await screen.findByTestId('pane');
  return { view, user: userEvent.setup() };
}

async function write(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(await screen.findByTestId('composer-input'), text);
  await user.press(screen.getByRole('button', { name: 'Send' }));
}

test('SG-CHAT-001 SG-CHAT-005 SG-AID-001: the Pane shows the name, the AI mark and a disabled off-the-record switch', async () => {
  const db = await openTestDb();
  await setup(db, fakeReach('online'), { chat: recordingModel().model });
  expect(screen.getByRole('header', { name: 'Hollis, an AI companion' })).toBeOnTheScreen();
  const offRecord = screen.getByRole('switch');
  expect(offRecord.props['accessibilityState']).toMatchObject({ disabled: true });
  expect(screen.getByText('No letters yet. Write whenever you like.')).toBeOnTheScreen();
  expect(expectNamedTargets()).toBeGreaterThanOrEqual(2);
});

test('SG-NET-001 SG-NET-003 SG-ERR-010 A4: offline, a letter is saved, shows In the post, NET-01 copy and one crisis line', async () => {
  const db = await openTestDb();
  const { model, calls } = recordingModel();
  const { user } = await setup(db, fakeReach('offline'), { chat: model });
  await write(user, 'Dear Hollis, the tomatoes came up.');
  expect(await screen.findByText('Dear Hollis, the tomatoes came up.')).toBeOnTheScreen();
  expect(await screen.findByLabelText('In the post')).toBeOnTheScreen();
  expect(await screen.findByTestId('notice-NET-01')).toBeOnTheScreen();
  expect(screen.getByText('Not connected')).toBeOnTheScreen();
  expect(screen.getAllByTestId('degraded-crisis-line')).toHaveLength(1);
  expect(calls).toEqual([]);
  expect(await outbox(db.sql)).toEqual([{ priority: 'normal', turn_state: 'waiting-for-network' }]);
  expectNamedTargets();
});

test('SG-CHAT-004 SG-NET-005: back online, the waiting letter goes and the reply arrives', async () => {
  const db = await openTestDb();
  const reach = fakeReach('offline');
  const { model, calls } = recordingModel();
  const { user } = await setup(db, reach, { chat: model });
  await write(user, 'Are you there?');
  await screen.findByTestId('notice-NET-01');
  reach.goOnline();
  expect(await screen.findByText('Thank you for writing.')).toBeOnTheScreen();
  expect(calls).toHaveLength(1);
  await waitFor(() => {
    expect(screen.queryByTestId('notice-NET-01')).toBeNull();
  });
  expect(await outbox(db.sql)).toEqual([]);
});

test('SG-SAFE-002 SG-ERR-032 SG-CHAT-006 A6: a crisis phrase offline opens the card first, marks the letter safety, shows CHAT-07', async () => {
  const db = await openTestDb();
  const { model, calls } = recordingModel();
  const { user } = await setup(db, fakeReach('offline'), { chat: model });
  await write(user, "Some nights I want to die and I don't know who to tell.");
  expect(await screen.findByTestId('pane-crisis-card')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Call 988' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Text HOME to 741741' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Call 911' })).toBeOnTheScreen();
  expect(await screen.findByTestId('notice-CHAT-07')).toBeOnTheScreen();
  // The card is the screen's crisis line: no second SG-CRS-008 line while it is open.
  expect(screen.queryByTestId('degraded-crisis-line')).toBeNull();
  expect(calls).toEqual([]);
  expect(await outbox(db.sql)).toEqual([{ priority: 'safety', turn_state: 'waiting-for-network' }]);
  expectNamedTargets();
});

test('SG-SAFE-002 SG-NET-040: online, the crisis card is on screen before the letter is sent', async () => {
  const db = await openTestDb();
  const { model, calls } = recordingModel(() => screen.queryByTestId('pane-crisis-card') !== null);
  const { user } = await setup(db, fakeReach('online'), { chat: model });
  await write(user, 'I keep thinking about suicide.');
  expect(await screen.findByText('Thank you for writing.')).toBeOnTheScreen();
  expect(calls).toEqual([true]);
  await user.press(screen.getByRole('button', { name: 'Close crisis lines' }));
  expect(screen.queryByTestId('pane-crisis-card')).toBeNull();
});

test('SG-NET-005 A5: a letter in flight when the app was killed is shown on reopen and sent again', async () => {
  let db = await openTestDb();
  const clock = createFakeClock();
  const store = createChatStore({ sql: db.sql, clock, ids: createFakeIdGen(clock, createSeededRandom(9)) });
  await store.commitLetter({ text: 'Written just before the battery died.', priority: 'normal' });
  const rows = await store.pending();
  if (!rows.ok) throw new Error('pending');
  await store.setTurnState(rows.value, { s: 'sending', attempt: 1, startedAt: clock.now() });
  db = await reopen(db);
  const { model, calls } = recordingModel();
  await setup(db, fakeReach('online'), { chat: model });
  expect(await screen.findByText('Written just before the battery died.')).toBeOnTheScreen();
  expect(await screen.findByText('Thank you for writing.')).toBeOnTheScreen();
  expect(calls).toHaveLength(1);
});

test('SG-ERR-020 SG-ERR-022: typed text survives leaving the Pane and coming back', async () => {
  const db = await openTestDb();
  const { model } = recordingModel();
  const first = await setup(db, fakeReach('offline'), { chat: model });
  await first.user.type(await screen.findByTestId('composer-input'), 'half a thought');
  await waitFor(async () => {
    const r = await db.sql.first('SELECT parts_json FROM draft');
    expect(r.ok && r.value).toEqual({ parts_json: '[{"kind":"typed","text":"half a thought"}]' });
  });
  await first.view.unmount();
  await setup(db, fakeReach('offline'), { chat: model });
  expect(await screen.findByDisplayValue('half a thought')).toBeOnTheScreen();
});

test('SG-NET-002: a letter over 8,000 characters is not sent and every character stays in the field', async () => {
  const db = await openTestDb();
  const { model, calls } = recordingModel();
  const { user } = await setup(db, fakeReach('online'), { chat: model });
  const long = 'a'.repeat(8001);
  const input = await screen.findByTestId('composer-input');
  await user.paste(input, long);
  await user.press(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByTestId('notice-CHAT-06')).toBeOnTheScreen();
  expect(screen.getByDisplayValue(long)).toBeOnTheScreen();
  expect(await outbox(db.sql)).toEqual([]);
  expect(calls).toEqual([]);
});

test('SG-CHAT-002: without a wired model the dev build answers with the on-device fixture letter', async () => {
  const db = await openTestDb();
  const { user } = await setup(db, fakeReach('online'));
  await write(user, 'Hello?');
  expect(await screen.findByText(/practice reply written on the phone/)).toBeOnTheScreen();
});

test('SG-ERR-004: with no notebook to open, the Pane says so plainly and shows no code', async () => {
  await render(<PaneScreen name="Hollis" recipient="Anthropic, PBC" />, { wrapper: withDeps(testDeps()) });
  expect(await screen.findByText("Slowglass can't open your notebook right now.")).toBeOnTheScreen();
  expect(screen.queryByText(/NotFound|storage|error/i)).toBeNull();
});
