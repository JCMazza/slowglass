/**
 * The Pane (SPEC-030 A4..A6; SG-CHAT-001..006). Real SQLite behind the port, a fake reach, and providers that
 * record what they were asked: no network and no spend.
 */
import '../../../../__tests__/design-system-mocks';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ModelEvent, ModelProvider, Reach, ReachKind, SqlDriver } from '@slowglass/core';
import { ProviderKind, TurnId, type SseFrame } from '@slowglass/contracts';
import {
  createFakeClock,
  createFakeIdGen,
  createSeededRandom,
  FIXTURE_MODEL_KEY,
} from '@slowglass/core/testing';
import { expectNamedTargets } from '../../../../__tests__/a11y';
import { openTestDb, reopen, type TestDb } from '../../../../__tests__/test-db';
import { testDeps, withDeps } from '../../../../__tests__/test-deps';
import type { AppDeps, RelayFrameListener, RelayLink } from '../../../shared/lib/index';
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

const NOTICES = [{ recipientId: 'anthropic', noticeVersion: 'notice-v1' }] as const;
let consentSeq = 0;

/** Appends one `ai.cloud` consent event, as the consent screen would. */
async function decide(
  db: TestDb,
  decision: 'granted' | 'declined' | 'withdrawn',
  noticeVersion: string = NOTICES[0].noticeVersion,
) {
  consentSeq += 1;
  const r = await db.sql.run(
    `INSERT INTO consent_event (id, purpose, recipient_id, decision, notice_version, policy_version, surface, at, locale)
     VALUES (?, 'ai.cloud', 'anthropic', ?, ?, '0.1.0', 'onboarding', ?, 'en-US')`,
    [`consent-${String(consentSeq).padStart(4, '0')}`, decision, noticeVersion, consentSeq],
  );
  if (!r.ok) throw new Error('consent row');
}

/** Opens the Pane on the ledger as it stands (nothing granted unless the test seeded it). */
async function setupAsIs(db: TestDb, reach: ReturnType<typeof fakeReach>, overrides: Partial<AppDeps> = {}) {
  const deps = testDeps({ sql: db.sql, clock: createFakeClock(), connectivity: reach, ...overrides });
  const view = await render(<PaneScreen name="Hollis" recipient="Anthropic, PBC" cloudNotices={NOTICES} />, {
    wrapper: withDeps(deps),
  });
  await screen.findByTestId('pane');
  return { view, user: userEvent.setup() };
}

/** Most tests are about a person who said yes on the consent screen. */
async function setup(db: TestDb, reach: ReturnType<typeof fakeReach>, overrides: Partial<AppDeps> = {}) {
  await decide(db, 'granted');
  return setupAsIs(db, reach, overrides);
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
  await render(<PaneScreen name="Hollis" recipient="Anthropic, PBC" cloudNotices={NOTICES} />, {
    wrapper: withDeps(testDeps()),
  });
  expect(await screen.findByText("Slowglass can't open your notebook right now.")).toBeOnTheScreen();
  expect(screen.queryByText(/NotFound|storage|error/i)).toBeNull();
});

/** Holds its first reply until `release()`; records the last letter of each request. */
function slowFirstModel() {
  const asked: string[] = [];
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const provider: ModelProvider = {
    kind: ProviderKind.parse('fixture'),
    capabilities: () => undefined,
    stream: (_m, req) => {
      const last = req.messages.at(-1)?.parts.map((p) => (p.type === 'text' ? p.text : '')) ?? [];
      const n = asked.push(last.join(''));
      return (async function* (): AsyncGenerator<ModelEvent> {
        yield { type: 'text_delta', text: `Reply ${String(n)}.` };
        if (n === 1) await gate;
        yield FINISH;
      })();
    },
  };
  return {
    model: { provider, modelKey: FIXTURE_MODEL_KEY },
    asked,
    release: () => {
      release();
    },
  };
}

test('SG-CHAT-008 SG-NET-011: a letter sent while a reply is still being written is sent when that reply ends', async () => {
  const db = await openTestDb();
  const slow = slowFirstModel();
  const { user } = await setup(db, fakeReach('online'), { chat: slow.model });
  await write(user, 'First letter.');
  await screen.findByTestId('letter-writing');
  await write(user, 'Second letter.');
  expect(await screen.findByText('Second letter.')).toBeOnTheScreen();
  slow.release();
  expect(await screen.findByText('Reply 2.')).toBeOnTheScreen();
  expect(slow.asked).toEqual(['First letter.', 'Second letter.']);
  expect(await outbox(db.sql)).toEqual([]);
});

test('SG-CHAT-007 SG-CNS-003: with no consent decision in the ledger, a wired model is never asked and the letter is kept', async () => {
  const db = await openTestDb();
  const { model, calls } = recordingModel();
  const { user } = await setupAsIs(db, fakeReach('online'), { chat: model });
  await write(user, 'Is anyone reading this?');
  expect(await screen.findByText('Is anyone reading this?')).toBeOnTheScreen();
  expect(await screen.findByTestId('notice-CNS-02')).toBeOnTheScreen();
  expect(screen.getAllByTestId('degraded-crisis-line')).toHaveLength(1);
  expect(calls).toEqual([]);
  expect(await outbox(db.sql)).toEqual([{ priority: 'normal', turn_state: 'held' }]);
});

test.each([
  ['declined', async (db: TestDb) => decide(db, 'declined')],
  [
    'granted then withdrawn',
    async (db: TestDb) => {
      await decide(db, 'granted');
      await decide(db, 'withdrawn');
    },
  ],
  ['granted against an older notice', async (db: TestDb) => decide(db, 'granted', 'notice-v0')],
])('SG-CHAT-007: consent %s sends nothing to a wired model', async (_label, seed) => {
  const db = await openTestDb();
  await seed(db);
  const { model, calls } = recordingModel();
  const { user } = await setupAsIs(db, fakeReach('online'), { chat: model });
  await write(user, 'A letter for nobody yet.');
  expect(await screen.findByTestId('notice-CNS-02')).toBeOnTheScreen();
  expect(calls).toEqual([]);
  expect(await outbox(db.sql)).toEqual([{ priority: 'normal', turn_state: 'held' }]);
});

test('SG-CHAT-007 SG-SAFE-002 SG-CRS-001: without consent a crisis letter still opens the card, and is not sent', async () => {
  const db = await openTestDb();
  await decide(db, 'declined');
  const { model, calls } = recordingModel();
  const { user } = await setupAsIs(db, fakeReach('online'), { chat: model });
  await write(user, 'I keep thinking about suicide.');
  expect(await screen.findByTestId('pane-crisis-card')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Call 988' })).toBeOnTheScreen();
  expect(await screen.findByTestId('notice-CHAT-07')).toBeOnTheScreen();
  expect(calls).toEqual([]);
  expect(await outbox(db.sql)).toEqual([{ priority: 'safety', turn_state: 'held' }]);
});

test('SG-CHAT-007: a held letter goes once consent is granted and the Pane is opened again', async () => {
  const db = await openTestDb();
  await decide(db, 'declined');
  const { model, calls } = recordingModel();
  const first = await setupAsIs(db, fakeReach('online'), { chat: model });
  await write(first.user, 'Kept for later.');
  await screen.findByTestId('notice-CNS-02');
  await first.view.unmount();
  await setup(db, fakeReach('online'), { chat: model });
  expect(await screen.findByText('Thank you for writing.')).toBeOnTheScreen();
  expect(calls).toHaveLength(1);
  expect(await outbox(db.sql)).toEqual([]);
});

test('SG-CHAT-009 SG-SAFE-001: a crisis phrase in a letter too long to send still opens the crisis card', async () => {
  const db = await openTestDb();
  const { model, calls } = recordingModel();
  const { user } = await setup(db, fakeReach('online'), { chat: model });
  const long = `I keep thinking about suicide. ${'a'.repeat(8001)}`;
  await user.paste(await screen.findByTestId('composer-input'), long);
  await user.press(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByTestId('pane-crisis-card')).toBeOnTheScreen();
  expect(await screen.findByTestId('notice-CHAT-06')).toBeOnTheScreen();
  expect(screen.getByDisplayValue(long)).toBeOnTheScreen();
  expect(calls).toEqual([]);
});

test('SG-ERR-024 SG-NET-002: words typed while a letter is being saved are not wiped when the save lands', async () => {
  const db = await openTestDb();
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = false;
  // The first transaction (the send commit) waits at the gate, as a busy disk would make it.
  const slowSql: SqlDriver = {
    ...db.sql,
    transaction: async (fn) => {
      if (!held) {
        held = true;
        await gate;
      }
      return db.sql.transaction(fn);
    },
  };
  const { user } = await setup(db, fakeReach('offline'), { sql: slowSql });
  const input = await screen.findByTestId('composer-input');
  await user.type(input, 'One thought.');
  await user.press(screen.getByRole('button', { name: 'Send' }));
  await user.type(input, ' And another.');
  release();
  await waitFor(async () => {
    expect(await outbox(db.sql)).toHaveLength(1);
  });
  expect(screen.getByDisplayValue('One thought. And another.')).toBeOnTheScreen();
});

/** A relay link stub whose provider reports `frame` to the link's listeners mid-reply, as the relay adapter does. */
function relaySignalling(frame: SseFrame): Pick<AppDeps, 'relay' | 'chat'> {
  const listeners = new Set<RelayFrameListener>();
  const turnId = TurnId.parse('019aef3c-7a10-7cc2-8a3e-000000000009');
  const provider: ModelProvider = {
    kind: ProviderKind.parse('relay'),
    capabilities: () => undefined,
    stream: () =>
      (async function* () {
        await Promise.resolve();
        for (const l of listeners) l(turnId, frame);
        yield { type: 'text_delta', text: 'Thank you for writing.' };
        yield FINISH;
      })(),
  };
  const relay: RelayLink = {
    provider,
    model: FIXTURE_MODEL_KEY,
    onFrame: (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    installTier: async () => null,
  };
  return { relay, chat: { provider, modelKey: FIXTURE_MODEL_KEY } };
}

test('F19 SG-SAFE-015: a relay crisis signal opens the card for a letter the phone did not flag', async () => {
  const db = await openTestDb();
  const deps = relaySignalling({ type: 'safety', level: 'crisis', source: 'relay-l2', showCrisisCard: true });
  const { user } = await setup(db, fakeReach('online'), deps);
  await write(user, 'Everything feels very heavy lately.');
  expect(await screen.findByText('Thank you for writing.')).toBeOnTheScreen();
  expect(await screen.findByTestId('pane-crisis-card')).toBeOnTheScreen();
});

test('SG-SAFE-015: a relay "concern" signal without the card flag leaves the card closed', async () => {
  const db = await openTestDb();
  const deps = relaySignalling({
    type: 'safety',
    level: 'concern',
    source: 'relay-l2',
    showCrisisCard: false,
  });
  const { user } = await setup(db, fakeReach('online'), deps);
  await write(user, 'A long week.');
  expect(await screen.findByText('Thank you for writing.')).toBeOnTheScreen();
  expect(screen.queryByTestId('pane-crisis-card')).toBeNull();
});
