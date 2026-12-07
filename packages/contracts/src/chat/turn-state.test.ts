import { describe, expect, test } from 'vitest';
import { SupportRef } from '../ids';
import { Handle, SLOT_FIELDS, StrictReply } from '../guard';
import { TURN_STATE_NAMES, TurnState } from './turn-state';

describe('SPEC-025 TurnState (contracts v0)', () => {
  test('every state in the SPEC-025 §6.2.1 diagram parses and round-trips; unknown keys are rejected', () => {
    const samples: unknown[] = [
      { s: 'queued' },
      { s: 'waiting-for-network', why: 'portal', since: 1 },
      { s: 'held', why: 'dozing', retryAt: 2 },
      { s: 'held', why: 'consent-needed' },
      { s: 'sending', attempt: 2, startedAt: 3 },
      { s: 'streaming', shownChars: 10, ckptSeq: 1, lastFrameAt: 4 },
      { s: 'continuing', fromSeq: 1, attempt: 1 },
      { s: 'partial', ckptSeq: 2, why: 'gave-up' },
      { s: 'complete', finish: 'stop' },
      { s: 'failed', kind: 'provider', code: 'InvalidRequest', ref: 'K7M-2QZ' },
      { s: 'cancelled', reason: 'user' },
    ];
    const names = samples.map((x) => TurnState.parse(x).s);
    expect(new Set(names)).toEqual(new Set(TURN_STATE_NAMES));
    expect(TurnState.safeParse({ s: 'queued', text: 'hello' }).success).toBe(false);
    expect(TurnState.safeParse({ s: 'sending', attempt: 4, startedAt: 1 }).success).toBe(false);
  });

  test('SupportRef is 6 Crockford characters (no I, L, O, U)', () => {
    expect(SupportRef.safeParse('K7M-2QZ').success).toBe(true);
    expect(SupportRef.safeParse('K7M-2QO').success).toBe(false);
    expect(SupportRef.safeParse('k7m-2qz').success).toBe(false);
  });
});

describe('SPEC-023 guard contracts (contracts v0)', () => {
  test('handles carry a kind, a number and a 2-char salt without i, l or o', () => {
    expect(Handle.safeParse('n12ab').success).toBe(true);
    expect(Handle.safeParse('m9999zz').success).toBe(true);
    expect(Handle.safeParse('n0ab').success).toBe(false);
    expect(Handle.safeParse('n1al').success).toBe(false);
    expect(Handle.safeParse('x1ab').success).toBe(false);
  });

  test('strict replies need 1..24 sentences and at most 8 cites each', () => {
    expect(StrictReply.safeParse({ sentences: [{ text: 'Hi.', cites: [], kind: 'chat' }] }).success).toBe(
      true,
    );
    expect(StrictReply.safeParse({ sentences: [] }).success).toBe(false);
  });

  test('weight is never a slot field', () => {
    for (const fields of Object.values(SLOT_FIELDS)) expect(fields).not.toContain('weight');
  });
});
