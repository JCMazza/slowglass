import { describe, expect, expectTypeOf, test } from 'vitest';
import type { TurnCancelReason, TurnErrorKind } from '@slowglass/contracts';
import { ModelKey, ProviderId, TurnState } from '@slowglass/contracts';
import { resolveCatalogueId, type CopyContext } from './catalogue';
import { CATALOGUE_IDS } from './catalogue-ids';
import { copyForTurnState, type StateCopyContext } from './state-copy';
import type { AppError, CancelReason, ErrorKind } from './taxonomy';

const ctx: CopyContext = {
  reach: 'online',
  afterFirstFrame: false,
  edgeReached: true,
  chainExhausted: true,
  surface: 'pane',
};
const states: StateCopyContext = {
  safetyLetter: false,
  pausedByDailyLimit: false,
  lettersModeFromConsent: false,
  probation: false,
};
const provider = (
  code: 'StreamDropped' | 'OutputInvalid' | 'DuplicateTurn' | 'LeaseExpired',
  afterFirstToken: boolean,
): AppError => ({
  kind: 'provider',
  code,
  providerId: ProviderId.parse('fixture'),
  modelKey: ModelKey.parse('fixture'),
  afterFirstToken,
});

describe('SPEC-025 error-copy catalogue (§6.7.8)', () => {
  test('contracts mirror core: TurnState error kinds and cancel reasons equal the taxonomy', () => {
    expectTypeOf<TurnErrorKind>().toEqualTypeOf<ErrorKind>();
    expectTypeOf<TurnCancelReason>().toEqualTypeOf<CancelReason>();
  });

  test('catalogue IDs are unique', () => {
    expect(new Set(CATALOGUE_IDS).size).toBe(CATALOGUE_IDS.length);
  });

  test('notable mappings: 413 and over-long letters → CHAT-06, 1027 → SRV-01b, 5xx → SRV-01', () => {
    expect(resolveCatalogueId({ kind: 'network', code: 'HttpStatus', status: 413 }, ctx)).toBe('CHAT-06');
    expect(resolveCatalogueId({ kind: 'network', code: 'HttpStatus', status: 1027 }, ctx)).toBe('SRV-01b');
    expect(resolveCatalogueId({ kind: 'network', code: 'HttpStatus', status: 503 }, ctx)).toBe('SRV-01');
    expect(
      resolveCatalogueId(
        { kind: 'validation', code: 'OutOfRange', boundary: 'worker-request', paths: ['messages'] },
        ctx,
      ),
    ).toBe('CHAT-06');
  });

  test('StreamDropped: CHAT-02 while continuing, CHAT-03 once retries are spent', () => {
    expect(resolveCatalogueId(provider('StreamDropped', true), { ...ctx, chainExhausted: false })).toBe(
      'CHAT-02',
    );
    expect(resolveCatalogueId(provider('StreamDropped', true), ctx)).toBe('CHAT-03');
  });

  test('SG-NET-054 relay restart signals: silent while the one restart is possible, then CHAT-08, or CHAT-03 with a partial reply', () => {
    for (const code of ['DuplicateTurn', 'LeaseExpired'] as const) {
      expect(resolveCatalogueId(provider(code, false), { ...ctx, chainExhausted: false })).toBe('SILENT');
      expect(resolveCatalogueId(provider(code, false), ctx)).toBe('CHAT-08');
      expect(resolveCatalogueId(provider(code, false), { ...ctx, afterFirstFrame: true })).toBe('CHAT-03');
      // Never the "problem on our side" alert that InvalidRequest shows.
      expect(resolveCatalogueId(provider(code, false), ctx)).not.toBe('CHAT-05');
    }
  });

  test('SPEC-023 control flow is silent: MemoryWriteRejected and content-bundle validation', () => {
    expect(resolveCatalogueId({ kind: 'safety', code: 'MemoryWriteRejected' }, ctx)).toBe('SILENT');
    expect(
      resolveCatalogueId(
        { kind: 'validation', code: 'Malformed', boundary: 'content-bundle', paths: [] },
        ctx,
      ),
    ).toBe('SILENT');
  });

  test('CipherUnavailable never offers a reset: it is the boot failure copy', () => {
    expect(resolveCatalogueId({ kind: 'storage', code: 'CipherUnavailable' }, ctx)).toBe('UNK-02');
  });
});

describe('SPEC-025 COPY_BY_STATE', () => {
  test('SG-ERR-032 a waiting or held safety letter always shows CHAT-07', () => {
    const safe = { ...states, safetyLetter: true };
    const w = TurnState.parse({ s: 'waiting-for-network', why: 'offline', since: 1 });
    const h = TurnState.parse({ s: 'held', why: 'quota' });
    expect(copyForTurnState(w, safe)).toBe('CHAT-07');
    expect(copyForTurnState(h, safe)).toBe('CHAT-07');
    expect(copyForTurnState(w, states)).toBe('NET-01');
  });

  test('status-label states show no error copy; failed shows CHAT-05', () => {
    expect(copyForTurnState(TurnState.parse({ s: 'queued' }), states)).toBe('NONE');
    expect(copyForTurnState(TurnState.parse({ s: 'complete', finish: 'stop' }), states)).toBe('NONE');
    expect(copyForTurnState(TurnState.parse({ s: 'partial', ckptSeq: 1, why: 'expired' }), states)).toBe(
      'CHAT-03',
    );
    const failed = TurnState.parse({ s: 'failed', kind: 'provider', code: 'AdapterBug', ref: 'K7M-2QZ' });
    expect(copyForTurnState(failed, states)).toBe('CHAT-05');
  });

  test('SG-ERR-001 SPEC-025/P5 every TurnState maps to exactly one catalogue entry or to none', () => {
    const all: unknown[] = [
      { s: 'queued' },
      ...['offline', 'portal', 'relay-unreachable', 'service-busy'].map((why) => ({
        s: 'waiting-for-network',
        why,
        since: 1,
      })),
      ...['dozing', 'letters-mode', 'update-required', 'consent-needed', 'quota'].map((why) => ({
        s: 'held',
        why,
      })),
      { s: 'sending', attempt: 1, startedAt: 1 },
      { s: 'streaming', shownChars: 1, ckptSeq: 0, lastFrameAt: 1 },
      { s: 'continuing', fromSeq: 1, attempt: 1 },
      ...['offline', 'expired', 'gave-up'].map((why) => ({ s: 'partial', ckptSeq: 1, why })),
      { s: 'complete', finish: 'stop' },
      { s: 'failed', kind: 'network', code: 'HttpStatus', ref: 'K7M-2QZ' },
      { s: 'cancelled', reason: 'user' },
    ];
    const ok = new Set<string>([...CATALOGUE_IDS, 'NONE']);
    for (const raw of all) {
      for (const flags of [states, { ...states, safetyLetter: true, probation: true }]) {
        expect(ok.has(copyForTurnState(TurnState.parse(raw), flags))).toBe(true);
      }
    }
  });
});
