/**
 * Notebook state and actions (SPEC-035). Loads the three lists and runs one action at a time across the
 * whole Notebook: while an action and the reload after it are under way, `busy` is true and every card's
 * controls are inert (the SQLite driver has one connection and no queue). A failed write leaves the lists
 * as they were and raises a plain line (SG-MEM-030); the Amend editor keeps the person's words because the
 * field owns its text.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SqlDriver } from '@slowglass/core';
import { createIdGen, useDeps } from '../../../shared/lib/index';
import {
  amendNote,
  forgetNote,
  setPressed,
  strikeNote,
  type NoteActionError,
} from '../data/notebook-actions';
import { listCurrentNotes, listStruckNotes, loadReadingLines, type NoteView } from '../data/notebook-store';

interface NotebookData {
  readonly notes: readonly NoteView[];
  readonly struck: readonly NoteView[];
  readonly reading: readonly string[];
}

/** The last thing that happened, shown once above the lists. */
type Outcome = 'struck' | 'forgotten' | 'problem' | 'gone' | null;

export interface Notebook {
  readonly data: NotebookData | null;
  readonly outcome: Outcome;
  /** An action or the reload after it is under way; every control waits. */
  readonly busy: boolean;
  /** Strike and Forget need a tombstone hasher (SG-MEM-028). */
  readonly canTombstone: boolean;
  readonly amend: (uid: string, text: string) => Promise<boolean>;
  readonly press: (uid: string, pressed: boolean) => Promise<boolean>;
  readonly strike: (uid: string) => Promise<boolean>;
  readonly forget: (uid: string) => Promise<boolean>;
}

const EMPTY: NotebookData = { notes: [], struck: [], reading: [] };

type Work = () => Promise<{ readonly ok: true } | { readonly ok: false; readonly error: NoteActionError }>;

/** The three lists, reloaded whenever `version` changes; `onLoaded` runs after each load lands. */
function useNotebookData(sql: SqlDriver, version: number, onLoaded: () => void): NotebookData | null {
  const { logger } = useDeps();
  const [data, setData] = useState<NotebookData | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([listCurrentNotes(sql), listStruckNotes(sql), loadReadingLines(sql)]).then(
      ([notes, struck, reading]) => {
        if (!live) return;
        for (const r of [notes, struck, reading]) if (!r.ok) logger.error(r.error);
        setData({
          notes: notes.ok ? notes.value : EMPTY.notes,
          struck: struck.ok ? struck.value : EMPTY.struck,
          reading: reading.ok ? reading.value : EMPTY.reading,
        });
        onLoaded();
      },
    );
    return () => {
      live = false;
    };
  }, [sql, logger, version, onLoaded]);
  return data;
}

/** One action at a time; `busy` stays set until the reload after a success lands. */
function useSerialRunner() {
  const { logger } = useDeps();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [version, setVersion] = useState(0);
  const settle = useCallback(() => {
    inFlight.current = false;
    setBusy(false);
  }, []);
  const run = useCallback(
    async (work: Work, done: Outcome): Promise<boolean> => {
      if (inFlight.current) return false;
      inFlight.current = true;
      setBusy(true);
      const r = await work();
      if (!r.ok) {
        logger.error(r.error);
        const gone = r.error.code === 'NoteNotFound';
        setOutcome(gone ? 'gone' : 'problem');
        // A note that is already gone needs the reload too; any other failure changed nothing.
        if (gone) setVersion((v) => v + 1);
        else settle();
        return false;
      }
      setOutcome(done);
      setVersion((v) => v + 1);
      return true;
    },
    [logger, settle],
  );
  return { busy, outcome, version, run, settle };
}

export function useNotebook(sql: SqlDriver): Notebook {
  const { clock, tombstoneHasher: hash } = useDeps();
  const runner = useSerialRunner();
  const data = useNotebookData(sql, runner.version, runner.settle);
  const ids = useMemo(() => createIdGen(clock), [clock]);
  const { run } = runner;
  return {
    data,
    outcome: runner.outcome,
    busy: runner.busy,
    canTombstone: hash !== undefined,
    amend: (uid, text) => run(() => amendNote({ sql, clock, newUid: () => ids.uuidv7() }, uid, text), null),
    press: (uid, pressed) => run(() => setPressed({ sql, clock }, uid, pressed), null),
    strike: (uid) =>
      hash === undefined
        ? Promise.resolve(false)
        : run(() => strikeNote({ sql, clock, hash }, uid), 'struck'),
    forget: (uid) =>
      hash === undefined
        ? Promise.resolve(false)
        : run(() => forgetNote({ sql, clock, hash }, uid), 'forgotten'),
  };
}
