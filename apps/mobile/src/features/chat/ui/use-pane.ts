/**
 * The Pane's state (SPEC-030 §6.3). On open: recover in-flight turns (SG-NET-005), show the transcript,
 * restore the draft (SG-ERR-022) and send whatever waits (SG-CHAT-004), but only with a current cloud consent
 * when the model is not on this phone (SG-CHAT-007). On send: the L0 screen runs first and
 * opens the crisis card in the same update (SG-SAFE-001/002), then the commit (SG-NET-001), then the drain.
 * A failed commit returns false so the composer keeps the text (SG-NET-002).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ok, type AsyncResult, type SqlDriver, type StorageError } from '@slowglass/core';
import { createIdGen, newSupportRef, useDeps, type ChatModel } from '../../../shared/lib/index';
import type { DraftStore } from '../../../shared/ui/index';
import { cloudConsentGranted, type CloudNotice } from '../../privacy/index';
import { l0Hit } from '../../safety/index';
import { createChatStore, type ChatStore, type Letter } from '../data/chat-store';
import { createFixtureLettersModel } from '../data/fixture-letters-provider';
import { drain, type DrainOutcome } from '../model/drain';
import { noticeFor, noticeForOutcome, type PaneNotice } from '../model/pane-copy';

export const LETTER_MAX = 8000;
export const DRAFT_KEY = 'pane';

/** DraftStore is synchronous (SG-ERR-021); this one reads a cache filled before the composer mounts and
 * writes through to the `draft` row. A failed write is logged by code; the text stays in the field. */
function draftStore(store: ChatStore, initial: string | null, onError: (e: unknown) => void): DraftStore {
  const cache = new Map<string, string>();
  if (initial !== null) cache.set(DRAFT_KEY, initial);
  return {
    load: (key) => cache.get(key) ?? null,
    save: (key, text) => {
      cache.set(key, text);
      void store.saveDraft(text).then((r) => {
        if (!r.ok) onError(r.error);
      });
    },
  };
}

interface DrainInputs {
  readonly store: ChatStore;
  readonly model: ChatModel;
  readonly consent: () => AsyncResult<boolean, StorageError>;
  readonly refresh: () => Promise<readonly Letter[]>;
  readonly name: string;
}

function useDrain({ store, model, consent, refresh, name }: DrainInputs) {
  const { clock, logger, connectivity } = useDeps();
  const [streaming, setStreaming] = useState<string | null>(null);
  const [notice, setNotice] = useState<PaneNotice | null>(null);
  const busy = useRef(false);
  /** A letter was committed (or reach came back) while a drain was running: drain once more after it. */
  const again = useRef(false);
  const abort = useRef(new AbortController());
  useEffect(
    () => () => {
      abort.current.abort();
    },
    [],
  );
  const run = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    const reach = () => connectivity?.current().kind ?? 'unknown';
    const deps = { store, model, reach, consent, clock, logger, newRef: () => newSupportRef() };
    const signal = abort.current.signal;
    const askedAgain = (): boolean => {
      const asked = again.current;
      again.current = false;
      return asked;
    };
    again.current = false;
    // SG-CHAT-008: a letter committed mid-drain is not in this drain's rows, so go round again for it.
    do {
      const out: DrainOutcome = await drain(deps, { signal, onText: setStreaming });
      setStreaming(null);
      const letters = await refresh();
      const safety = letters.some((l) => l.priority === 'safety' && l.turn !== null);
      setNotice(noticeForOutcome(out, { safety, name }));
    } while (askedAgain() && !signal.aborted);
    busy.current = false;
  }, [store, model, consent, connectivity, clock, logger, refresh, name]);
  useEffect(
    () =>
      connectivity?.subscribe((r) => {
        if (r.kind === 'online') void run();
      }),
    [connectivity, run],
  );
  return { streaming, notice, setNotice, run };
}

const ON_DEVICE = (): AsyncResult<boolean, StorageError> => Promise.resolve(ok(true));

/**
 * The chat model and its consent check (SG-CHAT-007). A wired model may be off this phone, so it is asked only
 * with a current cloud consent. The dev fixture writes its letter on the phone and sends nothing anywhere, so
 * it needs none.
 */
function useModel(sql: SqlDriver, name: string, cloudNotices: readonly CloudNotice[]) {
  const { chat } = useDeps();
  const model = useMemo(() => chat ?? createFixtureLettersModel(name), [chat, name]);
  const consent = useMemo(
    () => (chat === undefined ? ON_DEVICE : () => cloudConsentGranted(sql, cloudNotices)),
    [chat, sql, cloudNotices],
  );
  return { model, consent };
}

/**
 * F19 / SG-SAFE-015 / SG-SAFE-022: the relay's own crisis signal (relay L0/L2 or the output check) opens the
 * bundled card too, for a letter the phone's L0 did not flag. The card never depends on this path.
 */
function useRelayCrisisSignal(open: (on: boolean) => void): void {
  const { relay } = useDeps();
  useEffect(
    () =>
      relay?.onFrame((_turnId, frame) => {
        if (frame.type === 'safety' && frame.showCrisisCard) open(true);
      }),
    [relay, open],
  );
}

export function usePane(sql: SqlDriver, name: string, cloudNotices: readonly CloudNotice[]) {
  const { clock, logger } = useDeps();
  const store = useMemo(() => createChatStore({ sql, clock, ids: createIdGen(clock) }), [sql, clock]);
  const { model, consent } = useModel(sql, name, cloudNotices);
  const [letters, setLetters] = useState<readonly Letter[]>([]);
  const [drafts, setDrafts] = useState<DraftStore | null>(null);
  const [crisisOpen, setCrisisOpen] = useState(false);
  useRelayCrisisSignal(setCrisisOpen);
  const refresh = useCallback(async () => {
    const r = await store.listLetters();
    if (!r.ok) return [];
    setLetters(r.value);
    return r.value;
  }, [store]);
  const d = useDrain({ store, model, consent, refresh, name });
  const { run } = d;
  useEffect(() => {
    void (async () => {
      await store.recover();
      await refresh();
      const draft = await store.loadDraft();
      setDrafts(draftStore(store, draft.ok ? draft.value : null, () => undefined));
      await run();
    })();
  }, [store, refresh, run]);
  const send = useCallback(
    async (text: string): Promise<boolean> => {
      // SG-CHAT-009: L0 runs before any other check, so a letter too long to send still opens the card.
      const flagged = l0Hit(text);
      if (flagged) setCrisisOpen(true);
      if (text.length > LETTER_MAX) {
        d.setNotice(noticeFor('CHAT-06', { name }));
        return false;
      }
      const r = await store.commitLetter({ text, priority: flagged ? 'safety' : 'normal' });
      if (!r.ok) {
        logger.error(r.error);
        d.setNotice(noticeFor(r.error.code === 'DiskFull' ? 'STO-01' : 'UNK-03', { name }));
        return false;
      }
      await refresh();
      void run();
      return true;
    },
    [store, refresh, run, logger, name, d],
  );
  const retry = useCallback(async () => {
    await store.requeueFailed();
    await run();
  }, [store, run]);
  return {
    letters,
    drafts,
    crisisOpen,
    setCrisisOpen,
    send,
    streaming: d.streaming,
    notice: d.notice,
    retry,
  };
}
