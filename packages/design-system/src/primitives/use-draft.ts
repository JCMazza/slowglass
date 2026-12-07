/**
 * Draft keeping for TextField (SPEC-029 SG-UI-021; SPEC-025 SG-ERR-020..022). The typed text lives in the
 * field's own state, so no parent re-render, error or prop change can replace it. With a DraftStore it is also
 * saved 300 ms after the last keystroke, on blur, when the app goes to the background and on unmount, and
 * restored on mount. Only `clear()` (the caller's commit, e.g. after a letter is safely in the outbox)
 * discards it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** Where drafts persist. W4 implements it over the `draft` row (SPEC-025); synchronous by design (SG-ERR-021). */
export interface DraftStore {
  load(key: string): string | null;
  save(key: string, text: string): void;
}

export interface DraftBinding {
  readonly key: string;
  readonly store: DraftStore;
}

/** SPEC-025 SG-ERR-020: saved within 300 ms of the last change. */
export const DRAFT_DEBOUNCE_MS = 300;

export interface DraftState {
  readonly text: string;
  readonly change: (next: string) => void;
  readonly flush: () => void;
  readonly clear: () => void;
}

export function useDraft(draft: DraftBinding | undefined, initialValue: string): DraftState {
  const [text, setText] = useState(() => draft?.store.load(draft.key) ?? initialValue);
  const latest = useRef(text);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const binding = useRef(draft);
  binding.current = draft;

  const flush = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const b = binding.current;
    if (!dirty.current || b === undefined) return;
    dirty.current = false;
    b.store.save(b.key, latest.current);
  }, []);

  const change = useCallback(
    (next: string) => {
      latest.current = next;
      dirty.current = true;
      setText(next);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(flush, DRAFT_DEBOUNCE_MS);
    },
    [flush],
  );

  const clear = useCallback(() => {
    latest.current = '';
    dirty.current = true;
    setText('');
    flush();
  }, [flush]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  return { text, change, flush, clear };
}
