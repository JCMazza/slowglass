/** The Notebook, read only (SPEC-030 A7; SG-MEM-001..003). Real SQLite with the v4 notebook schema. */
import '../../../../__tests__/design-system-mocks';
import { render, screen, within } from '@testing-library/react-native';
import type { SqlDriver } from '@slowglass/core';
import { expectNamedTargets } from '../../../../__tests__/a11y';
import { openTestDb } from '../../../../__tests__/test-db';
import { testDeps, withDeps } from '../../../../__tests__/test-deps';
import { listCurrentNotes, NOTES_PAGE } from '../data/notebook-store';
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
}

async function seed(sql: SqlDriver, notes: readonly NoteSeed[]): Promise<void> {
  await sql.run(
    "INSERT INTO entity (id, uid, kind, display_name, created_at, updated_at) VALUES (1, 'e-self', 'self', 'You', 0, 0)",
  );
  for (const [i, n] of notes.entries()) {
    const r = await sql.run(
      `INSERT INTO field_note (uid, lineage_uid, subject_entity_id, predicate, cardinality, text, kind, sensitivity,
         ink, provenance, source_kind, recorded_at, superseded_at, status, updated_at)
       VALUES (?, ?, 1, ?, 'many', ?, 'fact', 'normal', ?, ?, 'letter', ?, ?, ?, ?)`,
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
        n.at,
      ],
    );
    if (!r.ok) throw new Error(`seed failed: ${r.error.code}`);
  }
}

test('SG-MEM-001 SG-MEM-002 A7: current notes show newest first with provenance, pencil or ink, and date', async () => {
  const db = await openTestDb();
  await seed(db.sql, [
    { uid: 'n1', text: 'Has a dog called Pip.', at: T0, ink: 'ink', provenance: 'typed' },
    { uid: 'n2', text: 'Grows tomatoes on the balcony.', at: T0 + DAY, provenance: 'pasted' },
    { uid: 'n3', text: 'Old note, replaced.', at: T0 + 2 * DAY, superseded: true },
    { uid: 'n4', text: 'Struck note.', at: T0 + 3 * DAY, status: 'struck' },
    { uid: 'n5', text: 'Reads by the window.', at: T0 + 4 * DAY, provenance: 'ocr' },
  ]);
  await render(<NotebookScreen name="Hollis" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  await screen.findByTestId('note-n5');
  expect(screen.queryByText('Old note, replaced.')).toBeNull();
  expect(screen.queryByText('Struck note.')).toBeNull();
  const order = screen.getAllByTestId(/^note-/).map((n) => String(n.props['testID']));
  expect(order).toEqual(['note-n5', 'note-n2', 'note-n1']);
  expect(
    within(screen.getByTestId('note-n1')).getByText('In ink · from something you wrote · Nov 3, 2026'),
  ).toBeOnTheScreen();
  expect(
    within(screen.getByTestId('note-n2')).getByText(/In pencil · from something you pasted/),
  ).toBeOnTheScreen();
  expect(within(screen.getByTestId('note-n5')).getByText(/from a photo/)).toBeOnTheScreen();
  // Read only: no edit, strike or press controls in this slice.
  expect(expectNamedTargets()).toBe(0);
});

test('SG-MEM-003: with no notes, the Notebook shows a plain empty state', async () => {
  const db = await openTestDb();
  await render(<NotebookScreen name="Wren" />, { wrapper: withDeps(testDeps({ sql: db.sql })) });
  expect(
    await screen.findByText('Nothing written down yet. Notes appear here as you and Wren talk.'),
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
  expect(
    noteDetail({ uid: 'x', text: 't', ink: 'pencil', provenance: 'tool', recorded_at: at }, 'en-US'),
  ).toBe('In pencil · from an errand · Jan 9, 2026');
});
