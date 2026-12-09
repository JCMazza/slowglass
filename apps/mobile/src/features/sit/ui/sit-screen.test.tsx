/**
 * Sit with Hollis (SPEC-033 A1..A5). A fake clock and Jest's fake timers stand in for time; the screen is
 * rendered beside the root layout's CrisisLine, as the app does, and a real migrated SQLite holds drafts.
 */
import '../../../../__tests__/design-system-mocks';
import { act, render, screen, userEvent, within } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { createFakeClock, type FakeClock } from '@slowglass/core/testing';
import { expectNamedTargets } from '../../../../__tests__/a11y';
import { openTestDb } from '../../../../__tests__/test-db';
import { testDeps, withDeps } from '../../../../__tests__/test-deps';
import type { AppDeps } from '../../../shared/lib/index';
import { CrisisLine } from '../../../shared/ui/index';
import { resetSitMemory } from '../data/sit-memory';
import { HollisFigure } from './hollis-figure';
import { poseShapes, SCUTES } from './hollis-shape';
import { SitEntry } from './sit-entry';
import { SitScreen } from './sit-screen';

const MIN = 60_000;
const CRISIS = 'Need someone now? Call or text 988';

let appStateHandlers: ((s: AppStateStatus) => void)[] = [];

beforeEach(() => {
  jest.useFakeTimers();
  resetSitMemory();
  appStateHandlers = [];
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    appStateHandlers.push(handler);
    return {
      remove: () => {
        appStateHandlers = appStateHandlers.filter((h) => h !== handler);
      },
    };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** The phone wakes: only an AppState change, no timer ticks in between. */
async function foreground() {
  await act(async () => {
    for (const h of [...appStateHandlers]) h('active');
  });
}

async function background() {
  await act(async () => {
    for (const h of [...appStateHandlers]) h('background');
  });
}

interface Setup {
  readonly clock: FakeClock;
  readonly onWrite: jest.Mock;
  readonly onHome: jest.Mock;
  readonly user: ReturnType<typeof userEvent.setup>;
  readonly deps: AppDeps;
  readonly unmount: () => Promise<void>;
}

async function setup(overrides: Partial<AppDeps> = {}, clock: FakeClock = createFakeClock()): Promise<Setup> {
  const deps = testDeps({ clock, ...overrides });
  const onWrite = jest.fn();
  const onHome = jest.fn();
  const view = await render(
    <>
      <SitScreen name="Hollis" onWrite={onWrite} onHome={onHome} />
      <CrisisLine />
    </>,
    { wrapper: withDeps(deps) },
  );
  await screen.findByTestId('sit-screen');
  return {
    clock,
    onWrite,
    onHome,
    deps,
    unmount: view.unmount,
    user: userEvent.setup({ advanceTimers: jest.advanceTimersByTime }),
  };
}

async function startSitting(s: Setup, minutes: 10 | 25 | 45 = 25) {
  await s.user.press(screen.getByTestId(`sit-length-${String(minutes)}`));
  await s.user.press(screen.getByRole('button', { name: 'Sit down' }));
  expect(await screen.findByTestId('time-ring')).toBeOnTheScreen();
}

test('SG-RITUAL-201 SG-RITUAL-210: the choice shows three lengths, an optional task line and the crisis line', async () => {
  await setup();
  for (const m of [10, 25, 45])
    expect(screen.getByRole('radio', { name: `${String(m)} minutes` })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: '25 minutes' }).props['accessibilityState']).toMatchObject({
    checked: true,
  });
  expect(await screen.findByTestId('sit-task')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: CRISIS })).toBeOnTheScreen();
  expect(screen.getByLabelText('Hollis')).toBeOnTheScreen();
  expectNamedTargets();
});

test('SG-RITUAL-203 SG-RITUAL-208 SG-RITUAL-205 A1: with the screen off, the halfway check-in comes from the start time', async () => {
  const s = await setup();
  await startSitting(s, 25);
  expect(screen.queryByTestId('sit-check-in')).toBeNull();
  await background();
  // 12.5 minutes pass on the wall clock while no timer fires (the phone slept).
  s.clock.advance(12.5 * MIN);
  await foreground();
  expect(screen.getByTestId('sit-check-in')).toBeOnTheScreen();
  expect(screen.getByText('Halfway. The lamp is still lit. How is it going?')).toBeOnTheScreen();
  expect(screen.getByLabelText('Time together, about halfway')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: CRISIS })).toBeOnTheScreen();
  expectNamedTargets();
});

test('SG-RITUAL-205: "Still going" closes the check-in and Hollis keeps reading', async () => {
  const s = await setup();
  await startSitting(s, 10);
  s.clock.advance(5 * MIN);
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
    'Halfway. The lamp is still lit. How is it going?',
  );
  await s.user.press(screen.getByRole('button', { name: 'Still going' }));
  expect(screen.queryByTestId('sit-check-in')).toBeNull();
  expect(screen.getByText("Good. I'll keep reading.")).toBeOnTheScreen();
});

test('SG-RITUAL-206: "Need a break" pauses the ring until they go back to it', async () => {
  const s = await setup();
  await startSitting(s, 10);
  s.clock.advance(5 * MIN);
  await foreground();
  await s.user.press(screen.getByRole('button', { name: 'Need a break' }));
  expect(screen.getByTestId('sit-resting')).toBeOnTheScreen();
  // A long break: the sit is not over, because time on a break does not count.
  s.clock.advance(30 * MIN);
  await foreground();
  expect(screen.getByTestId('sit-resting')).toBeOnTheScreen();
  await s.user.press(screen.getByRole('button', { name: 'Back to it' }));
  expect(screen.getByLabelText('Time together, about halfway')).toBeOnTheScreen();
  // The reply to "Still going" is not shown after a break.
  expect(screen.getByText("I'm here. Turning pages slowly.")).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: CRISIS })).toBeOnTheScreen();
});

test('SG-RITUAL-204 SG-GAME-201 A5: while sitting, nothing numeric about time is on screen', async () => {
  const s = await setup();
  await startSitting(s, 45);
  s.clock.advance(10 * MIN);
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(within(screen.getByTestId('sit-screen')).queryAllByText(/\d/)).toEqual([]);
  expect(screen.queryByText(/streak|score|in a row|left/i)).toBeNull();
  expect(screen.getByLabelText('Hollis')).toBeOnTheScreen();
});

test('SG-RITUAL-207 A4: when the time is up, Hollis is happy, says one line, and offers the Pane and home', async () => {
  const s = await setup();
  await startSitting(s, 10);
  s.clock.advance(11 * MIN);
  await foreground();
  expect(screen.getByTestId('sit-done')).toBeOnTheScreen();
  expect(screen.getByText('Sat and done. The ferns noticed, in their way.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: CRISIS })).toBeOnTheScreen();
  expect(within(screen.getByTestId('sit-screen')).queryAllByText(/\d/)).toEqual([]);
  expectNamedTargets();
  await s.user.press(screen.getByRole('button', { name: 'Write to Hollis about it' }));
  expect(s.onWrite).toHaveBeenCalledTimes(1);
});

test('SG-RITUAL-207: "Done early" at the check-in ends warmly; leaving by any way leaves a fresh choice behind', async () => {
  const s = await setup();
  await startSitting(s, 25);
  s.clock.advance(13 * MIN);
  await foreground();
  await s.user.press(screen.getByRole('button', { name: 'Done early' }));
  expect(screen.getByText('Done early. Fine by me. The tea is still warm.')).toBeOnTheScreen();
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(
    'There. Done early. Fine by me. The tea is still warm.',
  );
  await s.user.press(screen.getByRole('button', { name: 'Back home' }));
  expect(s.onHome).toHaveBeenCalledTimes(1);
  // The celebration stays put during the route transition.
  expect(screen.getByTestId('sit-done')).toBeOnTheScreen();
  // Android back (or the route replace) unmounts the screen; the next visit starts fresh.
  await s.unmount();
  await setup({}, s.clock);
  expect(screen.getByRole('button', { name: 'Sit down' })).toBeOnTheScreen();
});

test('SG-RITUAL-209: a sit that ran out while away shows the celebration once when they come back', async () => {
  const s = await setup();
  await startSitting(s, 10);
  await s.unmount();
  s.clock.advance(15 * MIN);
  await setup({}, s.clock);
  expect(screen.getByTestId('sit-done')).toBeOnTheScreen();
});

test('SG-RITUAL-209: leaving the screen mid-sit and coming back resumes the same sit', async () => {
  const s = await setup();
  await startSitting(s, 25);
  await s.unmount();
  s.clock.advance(20 * MIN);
  await setup({}, s.clock);
  expect(screen.getByLabelText('Time together, most of the way')).toBeOnTheScreen();
});

test('SG-RITUAL-202 A2: typed task text is kept in the draft row and comes back after leaving', async () => {
  const db = await openTestDb();
  const s = await setup({ sql: db.sql });
  const field = await screen.findByTestId('sit-task');
  await s.user.type(field, 'Tax forms');
  await act(async () => {
    jest.advanceTimersByTime(400);
  });
  await s.unmount();
  const rows = await db.sql.all("SELECT parts_json FROM draft WHERE conversation_id = 'sit'");
  expect(rows.ok && rows.value).toEqual([
    { parts_json: JSON.stringify([{ kind: 'typed', text: 'Tax forms' }]) },
  ]);

  // A new app run: memory is empty, the row brings the text back.
  resetSitMemory();
  const again = await setup({ sql: db.sql });
  expect((await screen.findByTestId('sit-task')).props['value']).toBe('Tax forms');
  await startSitting(again, 10);
  expect(screen.getByText('Working on: Tax forms')).toBeOnTheScreen();
});

test('SG-RITUAL-202: the task shows on the first sitting frame even when Start comes right after typing', async () => {
  const s = await setup();
  await s.user.type(await screen.findByTestId('sit-task'), 'Seed packets');
  await s.user.press(screen.getByRole('button', { name: 'Sit down' }));
  expect(screen.getByText('Working on: Seed packets')).toBeOnTheScreen();
});

test('SG-RITUAL-202: without the DB the text is still kept for this run', async () => {
  const s = await setup();
  await s.user.type(await screen.findByTestId('sit-task'), 'Letters');
  await s.unmount();
  await setup();
  expect((await screen.findByTestId('sit-task')).props['value']).toBe('Letters');
});

test('HollisFigure draws every pose and SitEntry is a named button', async () => {
  const onPress = jest.fn();
  expect(SCUTES.filter((x) => x.row === 'vertebral')).toHaveLength(5);
  expect(SCUTES).toHaveLength(13);
  expect(poseShapes('happy').eyesClosed).toBe(true);
  for (const pose of ['idle', 'happy', 'wave'] as const) {
    const view = await render(<HollisFigure pose={pose} label="Hollis" />);
    // The settle (or, under Reduce Motion, a 200 ms fade) finishes before the figure is checked.
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(screen.getByLabelText('Hollis')).toBeOnTheScreen();
    await view.unmount();
  }
  await render(<SitEntry name="Hollis" onPress={onPress} />);
  await userEvent
    .setup({ advanceTimers: jest.advanceTimersByTime })
    .press(screen.getByRole('button', { name: 'Sit with Hollis' }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expectNamedTargets();
});
