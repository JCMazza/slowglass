/**
 * Sends what waits in the outbox (SPEC-030 §6.3, SG-CHAT-002/003/004/007; SPEC-025 §6.2.1 subset). Nothing
 * is asked of the model without a current cloud consent (SG-CHAT-007). All waiting
 * letters go as one turn, safety letters first; reach offline, portal or relay-unreachable keeps them waiting
 * with no request at all (a safety letter included: SG-NET-043 only forbids holding it behind dozing, quota or
 * the lane pause). Replies come only through the `ModelProvider` port. Retries with jitter, checkpoints and
 * continuation are SPEC-025 work for a later slice; a dropped reply waits and is asked for again.
 */
import { SupportRef, type TurnState, type WaitWhy } from '@slowglass/contracts';
import type { AbortSignalLike, AsyncResult, Clock, Logger, ReachKind, StorageError } from '@slowglass/core';
import type { ChatModel } from '../../../shared/lib/index';
import type { ChatStore, PendingRow } from '../data/chat-store';
import { endFor, type TurnEnd } from './outcome';
import { buildRequest, HISTORY_LETTERS } from './request';

export interface DrainDeps {
  readonly store: ChatStore;
  readonly model: ChatModel;
  readonly reach: () => ReachKind;
  /**
   * SG-CHAT-007 (SPEC-014 SG-CNS-001): may letters leave this phone for the model right now? Asked before
   * every request. False or unreadable means no request is made; the letters stay in the outbox.
   */
  readonly consent: () => AsyncResult<boolean, StorageError>;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly newRef: () => string;
}

export type DrainOutcome =
  | { readonly kind: 'idle' }
  | { readonly kind: 'complete' }
  | { readonly kind: 'waiting'; readonly why: WaitWhy }
  | { readonly kind: 'held'; readonly why: Extract<TurnState, { s: 'held' }>['why'] }
  | { readonly kind: 'failed'; readonly ref: string }
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'storage'; readonly error: StorageError };

export interface DrainOptions {
  readonly signal: AbortSignalLike;
  /** The reply so far, for display; never logged or persisted mid-stream. */
  readonly onText: (soFar: string) => void;
}

const WAIT: Partial<Record<ReachKind, WaitWhy>> = {
  offline: 'offline',
  portal: 'portal',
  'relay-unreachable': 'relay-unreachable',
};

type Stream = { readonly text: string; readonly finish: string } | { readonly error: DrainOutcome };

async function stream(d: DrainDeps, rows: readonly PendingRow[], o: DrainOptions): Promise<Stream> {
  const letters = await d.store.listLetters(HISTORY_LETTERS);
  if (!letters.ok) return { error: { kind: 'storage', error: letters.error } };
  const turn = { turnId: rows[0]?.turnId ?? '', safety: rows.some((r) => r.priority === 'safety') };
  const req = buildRequest(letters.value, turn);
  const ctx = { signal: o.signal, deadlineMs: 60_000, clock: d.clock, log: d.logger, consent: [] };
  let text = '';
  for await (const ev of d.model.provider.stream(d.model.modelKey, req, ctx)) {
    if (ev.type === 'text_delta') {
      text += ev.text;
      o.onText(text);
    } else if (ev.type === 'finish') return { text, finish: ev.reason };
    else if (ev.type === 'error') return { error: await settle(d, rows, ev.error) };
  }
  // The stream ended without a terminal event: only an abort does that (port invariant 1).
  return { error: await settle(d, rows, { kind: 'cancelled', reason: 'unmount' }) };
}

/**
 * SG-NET-043 (P20): a turn holding a safety letter is never parked in a quota hold. The relay grants the crisis
 * exemption only on its own evidence, so it can soft-land a letter only the phone's L0 flagged; such a turn
 * waits as "service busy" and goes on the next drain instead. Consent holds still apply.
 */
function safetyEnd(end: TurnEnd, rows: readonly PendingRow[]): TurnEnd {
  if (end.to !== 'held' || end.why === 'consent-needed') return end;
  return rows.some((r) => r.priority === 'safety') ? { to: 'waiting', why: 'service-busy' } : end;
}

async function settle(
  d: DrainDeps,
  rows: readonly PendingRow[],
  e: Parameters<typeof endFor>[0],
): Promise<DrainOutcome> {
  if (e.kind !== 'cancelled') d.logger.error(e);
  const end = safetyEnd(endFor(e), rows);
  const now = d.clock.now();
  switch (end.to) {
    case 'waiting':
      await d.store.setTurnState(rows, { s: 'waiting-for-network', why: end.why, since: now });
      return { kind: 'waiting', why: end.why };
    case 'held':
      await d.store.setTurnState(rows, { s: 'held', why: end.why });
      return { kind: 'held', why: end.why };
    case 'failed': {
      const ref = SupportRef.parse(d.newRef());
      const code = e.kind === 'cancelled' ? 'Cancelled' : e.code;
      await d.store.setTurnState(rows, { s: 'failed', kind: e.kind, code, ref });
      return { kind: 'failed', ref };
    }
    case 'cancelled':
      await d.store.setTurnState(rows, { s: 'queued' });
      return { kind: 'cancelled' };
  }
}

/**
 * What keeps the waiting letters on the phone, or null when they may go. Consent comes first: without it
 * nothing is sent, a safety letter included (SG-CHAT-007; SG-NET-043 allows a device hold for
 * `consent-needed`, and the crisis card never depends on this path). Then reach.
 */
async function heldBack(d: DrainDeps, rows: readonly PendingRow[]): Promise<DrainOutcome | null> {
  const allowed = await d.consent();
  if (!allowed.ok) return { kind: 'storage', error: allowed.error };
  if (!allowed.value) {
    const h = await d.store.setTurnState(rows, { s: 'held', why: 'consent-needed' });
    return h.ok ? { kind: 'held', why: 'consent-needed' } : { kind: 'storage', error: h.error };
  }
  const why = WAIT[d.reach()];
  if (why === undefined) return null;
  const w = await d.store.setTurnState(rows, { s: 'waiting-for-network', why, since: d.clock.now() });
  return w.ok ? { kind: 'waiting', why } : { kind: 'storage', error: w.error };
}

export async function drain(d: DrainDeps, o: DrainOptions): Promise<DrainOutcome> {
  const rows = await d.store.pending();
  if (!rows.ok) return { kind: 'storage', error: rows.error };
  if (rows.value.length === 0) return { kind: 'idle' };
  const held = await heldBack(d, rows.value);
  if (held !== null) return held;
  const sending = await d.store.setTurnState(rows.value, {
    s: 'sending',
    attempt: 1,
    startedAt: d.clock.now(),
  });
  if (!sending.ok) return { kind: 'storage', error: sending.error };
  const out = await stream(d, rows.value, o);
  if ('error' in out) return out.error;
  const done = await d.store.completeTurn(rows.value, out);
  return done.ok ? { kind: 'complete' } : { kind: 'storage', error: done.error };
}
