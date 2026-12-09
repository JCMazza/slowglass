/** The Notebook (SPEC-030 A7; SPEC-035). Real SQLite with the v4 notebook schema; RNTL drives the actions. */
import '../../../../__tests__/design-system-mocks';
import { createHmac } from 'node:crypto';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { ok, type SqlDriver } from '@slowglass/core';
import { expectNamedTargets } from '../../../../__tests__/a11y';
import { openTestDb } from '../../../../__tests__/test-db';
import { testDeps, withDeps } from '../../../../__tests__/test-deps';
import { listCurrentNotes, NOTES_PAGE } from '../data/notebook-store';
import { createTombstoneHasher } from '../model/tombstone-key';
import { NotebookScreen, noteDetail } from './notebook-screen';

const DAY = 86_400_000;
const T0 = new Date(2026, 10, 3, 12).getTime(); // 3 Nov 2026

interface NoteSeed {
  readonly uid: string;
  readonly text: string;
  readonly ink?: 'pencil' | 'ink';
  readonly provenance?: 'typed' | 'pasted' | 'ocr' | 'tool';
  readonly at: number;
  readonly status?: 'active' | 'struck';
  readonly superseded?: boolean;
  readonly pressed?: boolean;
}

async function seed(sql: SqlDriver, notes: readonly NoteSeed[]): Promise<void> {
  await sql.run(
    "INSERT INTO entity (id, uid, kind, display_name, created_at, updated_at) VALUES (1, 'e-self', 'self', 'You', 0, 0)",
  );
  for (const [i, n] of notes.entries()) {
    const r = await sql.run(
      `INSERT INTO field_note (uid, lineage_uid, subject_entity_id, predicate, cardinality, text, kind, sensitivity,
         ink, provenance, source_kind, recorded_at, superseded_at, status, pressed, updated_at)
       VALUES (?, ?, 1, ?, 'many', ?, 'fact', 'normal', ?, ?, 'letter', ?, ?, ?, ?, ?)`,
      [
        n.uid,
        n.uid,
        `p${String(i)}`,
        n.text,
        n.ink ?? 'pencil',
        n.provenance ?? 'typed',
        n.at,
        n.superseded === true ? n.at + 1 : null,
        n.status ?? 'active',
        n.pressed === true ? 1 : 0,
        n.at,
      ],
    );
    if (!r.ok) throw new Error(`seed failed: ${r.error.code}`);
  }
}

const tombstoneHasher = createTombstoneHasher({
  key: async () => ok(new Uint8Array(32).fill(3)),
  hmacSha256: (k, d) => new Uint8Array(createHmac('sha256', k).update(d).digest()),
});

async function texts(sql: SqlDriver, q: string): Promise<readonly unknown[]> {
  const r = await sql.all(q);
  return r.ok ? r.value : [];
}

test('SG-MEM-001 SG-MEM-002 A7: current notes show newest first with provenance, pencil or ink, and date', async () => {
  const db = await openTestDb();
  await seed(db.sql, [
    { uid: 'n1', text: 'Has a dog called Pip.', at: T0, ink: 'ink', provenance: 'typed' },
    { uid: 'n2', text: 'Grows tomatoes on the balcony.', at: T0 + DAY, provenance: 'pasted' },
    { uid: 'n3', text: 'Old note, replaced.', at: T0 + 2 * DAY, superseded: true },
    { uid: 'n5', text: 'Reads by the window.', at: T0 + 4 * DAY, provenance: 'ocr' },
  ]);
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await screen.findByTestId('note-n5');
  expect(screen.queryByText('Old note, replaced.')).toBeNull();
  const order = screen.getAllByTestId(/^note-/).map((n) => String(n.props['testID']));
  expect(order).toEqual(['note-n5', 'note-n2', 'note-n1']);
  expect(
    within(screen.getByTestId('note-n1')).getByText('In ink · from something you wrote · Nov 3, 2026'),
  ).toBeOnTheScreen();
  expect(
    within(screen.getByTestId('note-n2')).getByText(/In pencil · from something you pasted/),
  ).toBeOnTheScreen();
  expect(within(screen.getByTestId('note-n5')).getByText(/from a photo/)).toBeOnTheScreen();
  expect(expectNamedTargets()).toBeGreaterThan(0);
});

test('SG-MEM-003 SG-MEM-031: with no notes and no reading, Hollis says the pages are blank', async () => {
  const db = await openTestDb();
  await render(<NotebookScreen name="Wren" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  expect(
    await screen.findByText('Blank pages so far. Anything I write down shows up here.'),
  ).toBeOnTheScreen();
});

test('SG-MEM-001: one page holds at most 200 notes', async () => {
  const db = await openTestDb();
  await seed(
    db.sql,
    Array.from({ length: NOTES_PAGE + 5 }, (_, i) => ({
      uid: `n${String(i)}`,
      text: `Note ${String(i)}`,
      at: T0 + i,
    })),
  );
  const r = await listCurrentNotes(db.sql);
  expect(r.ok && r.value.length).toBe(NOTES_PAGE);
  expect(r.ok && r.value[0]?.uid).toBe(`n${String(NOTES_PAGE + 4)}`);
});

test('SG-ERR-004: a notebook that cannot open is said plainly, with no code', async () => {
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps()) });
  expect(await screen.findByText("Slowglass can't open your notebook right now.")).toBeOnTheScreen();
  expect(screen.queryByText(/NotFound/)).toBeNull();
});

test('SG-MEM-002: the detail line names ink, provenance and the date in words', () => {
  const at = new Date(2026, 0, 9, 12).getTime();
  expect(noteDetail({ ink: 'pencil', provenance: 'tool', recorded_at: at }, 'en-US')).toBe(
    'In pencil · from an errand · Jan 9, 2026',
  );
});

test('SG-MEM-021: Amend edits in place and saves a new ink version', async () => {
  const db = await openTestDb();
  await seed(db.sql, [{ uid: 'n1', text: 'Has a cat called Pip.', at: T0, provenance: 'pasted' }]);
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await fireEvent.press(await screen.findByTestId('amend-n1'));
  expect(expectNamedTargets()).toBeGreaterThan(1);
  await fireEvent.changeText(screen.getByTestId('amend-field-n1'), 'Has a dog called Pip.');
  await fireEvent.press(screen.getByTestId('amend-save-n1'));
  expect(await screen.findByText('Has a dog called Pip.')).toBeOnTheScreen();
  expect(screen.queryByText('Has a cat called Pip.')).toBeNull();
  expect(screen.getByText(/In ink · from something you wrote/)).toBeOnTheScreen();
  expect(screen.getByLabelText(/^Has a dog called Pip\. In ink/)).toBeOnTheScreen();
  expect(
    await texts(db.sql, 'SELECT text, ink, user_locked FROM field_note WHERE superseded_at IS NULL'),
  ).toEqual([{ text: 'Has a dog called Pip.', ink: 'ink', user_locked: 1 }]);
});

test('SG-MEM-022: an empty amendment keeps the editor open and writes nothing', async () => {
  const db = await openTestDb();
  await seed(db.sql, [{ uid: 'n1', text: 'Grows tomatoes.', at: T0 }]);
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await fireEvent.press(await screen.findByTestId('amend-n1'));
  await fireEvent.changeText(screen.getByTestId('amend-field-n1'), '   ');
  await fireEvent.press(screen.getByTestId('amend-save-n1'));
  expect(await screen.findByText('Write something, or strike the note instead.')).toBeOnTheScreen();
  expect(screen.getByTestId('amend-field-n1').props['value']).toBe('   ');
  await fireEvent.changeText(screen.getByTestId('amend-field-n1'), 'x'.repeat(201));
  await fireEvent.press(screen.getByTestId('amend-save-n1'));
  expect(await screen.findByText('That runs past the page. Keep it under 200 characters.')).toBeOnTheScreen();
  expect(screen.getByTestId('amend-field-n1').props['value']).toBe('x'.repeat(201));
  expect(await texts(db.sql, 'SELECT text FROM field_note')).toEqual([{ text: 'Grows tomatoes.' }]);
});

test('SG-MEM-020 SG-MEM-023: Press moves a note into the Pressed section, Unpress puts it back', async () => {
  const db = await openTestDb();
  await seed(db.sql, [
    { uid: 'n1', text: 'Older note.', at: T0 },
    { uid: 'n2', text: 'Newer note.', at: T0 + DAY },
  ]);
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await fireEvent.press(await screen.findByTestId('press-n1'));
  await waitFor(() => {
    expect(within(screen.getByTestId('notebook-pressed')).getByText('Older note.')).toBeOnTheScreen();
  });
  expect(within(screen.getByTestId('notebook-notes')).getByText('Newer note.')).toBeOnTheScreen();
  expect(screen.getByLabelText(/^Pressed\. Older note\./)).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Pressed' })).toBeOnTheScreen();
  await fireEvent.press(within(screen.getByTestId('note-n1')).getByLabelText('Unpress'));
  await waitFor(() => {
    expect(screen.queryByTestId('notebook-pressed')).toBeNull();
  });
  expect(within(screen.getByTestId('notebook-notes')).getByText('Older note.')).toBeOnTheScreen();
  expect(await texts(db.sql, 'SELECT uid, pressed FROM field_note ORDER BY uid')).toEqual([
    { uid: 'n1', pressed: 0 },
    { uid: 'n2', pressed: 0 },
  ]);
});

test('SG-MEM-024 SG-MEM-032: Strike asks first, then crosses the note out into its own section', async () => {
  const db = await openTestDb();
  await seed(db.sql, [{ uid: 'n1', text: 'Has a cat.', at: T0 }]);
  await render(<NotebookScreen name="Hollis" />, {
    wrapper: withDeps(testDeps({ sql: db.sql, tombstoneHasher })),
  });
  await fireEvent.press(await screen.findByTestId('strike-n1'));
  expect(screen.getByText("Cross this out? Hollis won't use it.")).toBeOnTheScreen();
  expect(expectNamedTargets()).toBeGreaterThan(1);
  await fireEvent.press(screen.getByTestId('strike-keep-n1'));
  expect(await texts(db.sql, 'SELECT status FROM field_note')).toEqual([{ status: 'active' }]);
  await fireEvent.press(screen.getByTestId('strike-n1'));
  await fireEvent.press(screen.getByTestId('strike-yes-n1'));
  expect(await screen.findByText("Crossed out. I'll leave it be.")).toBeOnTheScreen();
  const struck = screen.getByTestId('notebook-struck');
  expect(within(struck).getByText('Has a cat.')).toBeOnTheScreen();
  expect(within(struck).queryByTestId('amend-n1')).toBeNull();
  expect(within(struck).getByTestId('forget-n1')).toBeOnTheScreen();
  expect(screen.getByLabelText(/^Crossed out\. Has a cat\./)).toBeOnTheScreen();
  expect(expectNamedTargets()).toBe(1);
  expect(await texts(db.sql, 'SELECT reason FROM tombstone')).toEqual([{ reason: 'strike' }]);
});

test('SG-MEM-025: Forget asks first, then the note leaves the notebook and a tombstone stays', async () => {
  const db = await openTestDb();
  await seed(db.sql, [
    { uid: 'n1', text: 'Has a cat.', at: T0 },
    { uid: 'n2', text: 'Reads by the window.', at: T0 + DAY },
  ]);
  await render(<NotebookScreen name="Hollis" />, {
    wrapper: withDeps(testDeps({ sql: db.sql, tombstoneHasher })),
  });
  await fireEvent.press(await screen.findByTestId('forget-n1'));
  expect(screen.getByText('Forget this note? It leaves this phone for good.')).toBeOnTheScreen();
  expect(expectNamedTargets()).toBeGreaterThan(1);
  await fireEvent.press(screen.getByTestId('forget-yes-n1'));
  expect(await screen.findByText('Gone. Torn out of the notebook.')).toBeOnTheScreen();
  expect(screen.getByTestId('notebook-outcome').props['accessibilityLiveRegion']).toBe('polite');
  expect(screen.queryByText('Has a cat.')).toBeNull();
  expect(screen.getByText('Reads by the window.')).toBeOnTheScreen();
  expect(await texts(db.sql, 'SELECT uid FROM field_note')).toEqual([{ uid: 'n2' }]);
  expect(await texts(db.sql, 'SELECT reason FROM tombstone')).toEqual([{ reason: 'forget' }]);
});

test('SG-MEM-028: without a tombstone key the Notebook offers no Strike or Forget', async () => {
  const db = await openTestDb();
  await seed(db.sql, [{ uid: 'n1', text: 'Has a cat.', at: T0 }]);
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await screen.findByTestId('amend-n1');
  expect(screen.getByTestId('press-n1')).toBeOnTheScreen();
  expect(screen.queryByTestId('strike-n1')).toBeNull();
  expect(screen.queryByTestId('forget-n1')).toBeNull();
});

test('SG-MEM-030: a write that does not finish is said plainly and the typed words stay', async () => {
  const db = await openTestDb();
  await seed(db.sql, [{ uid: 'n1', text: 'Grows tomatoes.', at: T0 }]);
  const real = db.sql;
  const failing: SqlDriver = {
    open: (dek) => real.open(dek),
    close: () => real.close(),
    run: (q, p) => real.run(q, p),
    all: (q, p) => real.all(q, p),
    first: (q, p) => real.first(q, p),
    transaction: async () => ({ ok: false, error: { kind: 'storage', code: 'Busy' } }),
  };
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: failing })) });
  await fireEvent.press(await screen.findByTestId('amend-n1'));
  await fireEvent.changeText(screen.getByTestId('amend-field-n1'), 'Grows beans.');
  await fireEvent.press(screen.getByTestId('amend-save-n1'));
  expect(
    await screen.findByText(
      "The notebook didn't take that change. Nothing moved. Have another go in a moment.",
    ),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('amend-field-n1').props['value']).toBe('Grows beans.');
  expect(screen.queryByText(/Busy/)).toBeNull();
  expect(await texts(db.sql, 'SELECT text FROM field_note')).toEqual([{ text: 'Grows tomatoes.' }]);
});

test('SG-MEM-030: a note already gone says so plainly and the list catches up', async () => {
  const db = await openTestDb();
  await seed(db.sql, [{ uid: 'n1', text: 'Grows tomatoes.', at: T0 }]);
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await screen.findByTestId('press-n1');
  await db.sql.run("UPDATE field_note SET status = 'struck'");
  await fireEvent.press(screen.getByTestId('press-n1'));
  expect(await screen.findByText('That note has already gone from the notebook.')).toBeOnTheScreen();
  await waitFor(() => {
    expect(within(screen.getByTestId('notebook-struck')).getByText('Grows tomatoes.')).toBeOnTheScreen();
  });
});

test('SG-MEM-030: one action at a time across the whole Notebook', async () => {
  const db = await openTestDb();
  await seed(db.sql, [
    { uid: 'n1', text: 'Older note.', at: T0 },
    { uid: 'n2', text: 'Newer note.', at: T0 + DAY },
  ]);
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const real = db.sql;
  const slow: SqlDriver = {
    open: (dek) => real.open(dek),
    close: () => real.close(),
    run: async (q, p) => {
      if (q.includes('pressed = ?')) await gate;
      return real.run(q, p);
    },
    all: (q, p) => real.all(q, p),
    first: (q, p) => real.first(q, p),
    transaction: (w) => real.transaction(w),
  };
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: slow })) });
  await fireEvent.press(await screen.findByTestId('press-n1'));
  expect(screen.getByTestId('press-n2').props['accessibilityState']).toMatchObject({ disabled: true });
  expect(screen.getByTestId('amend-n2').props['accessibilityState']).toMatchObject({ disabled: true });
  release();
  await waitFor(() => {
    expect(screen.getByTestId('press-n2').props['accessibilityState']).toMatchObject({ disabled: false });
  });
});

test('SG-MEM-029: the reading answers show read only, in question order, unknown ids dropped', async () => {
  const db = await openTestDb();
  await db.sql.run("INSERT INTO setting (key, value_json, updated_at) VALUES ('reading', ?, 0)", [
    JSON.stringify({ answers: { letters: 'short', morning: 'kettle', weather: 'hail', more: 'quiet' } }),
  ]);
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  const section = await screen.findByTestId('notebook-reading');
  const lines = within(section)
    .getAllByText(/./)
    .map((n) => String(n.props['children']));
  expect(lines).toEqual([
    'From your reading',
    'Your answers from the first day. Kept on this phone.',
    'Puts the kettle on first thing.',
    'Would like more quiet.',
    'Likes letters short and plain.',
  ]);
  expect(within(section).queryAllByRole('button')).toEqual([]);
  expect(screen.queryByTestId('notebook-empty')).toBeNull();
});
