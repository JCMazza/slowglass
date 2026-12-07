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

/**
 * The text to show after the binding moves from `prev` to `next`; the old text has already been saved under
 * `prev`. The new key's saved draft wins; with no earlier binding the text in memory is kept (and is dirty, so
 * it is saved under the new key); otherwise the field starts empty. O(1) plus one store read.
 */
function afterRebind(
  prev: DraftBinding | undefined,
  next: DraftBinding,
  current: string,
): { readonly text: string; readonly dirty: boolean } {
  const saved = next.store.load(next.key);
  if (saved !== null) return { text: saved, dirty: false };
  if (prev === undefined) return { text: current, dirty: current !== '' };
  return { text: '', dirty: false };
}

export function useDraft(draft: DraftBinding | undefined, initialValue: string): DraftState {
  const [text, setText] = useState(() => draft?.store.load(draft.key) ?? initialValue);
  const latest = useRef(text);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The binding the current text belongs to. It changes only in the effect below, after the pending text has
  // been flushed to it, so text typed under one key is never saved under another.
  const binding = useRef(draft);
  const key = draft?.key;
  const store = draft?.store;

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

  // A new draft key or store (e.g. the same composer reused for another thread): save what was typed under the
  // old binding first, then show the new binding's draft. With no earlier binding nothing was saved yet, so
  // the text in memory is kept and saved under the new key instead of being dropped.
  useEffect(() => {
    const prev = binding.current;
    if (prev?.key === key && prev?.store === store) return;
    flush();
    binding.current = key === undefined || store === undefined ? undefined : { key, store };
    if (binding.current === undefined) return;
    const next = afterRebind(prev, binding.current, latest.current);
    latest.current = next.text;
    dirty.current = next.dirty;
    setText(next.text);
    flush();
  }, [key, store, flush]);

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
