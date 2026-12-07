import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { decodeFrame, SSE_FRAME_TYPES, type SseFrame } from './frames';

const TURN_ID = '019aef3c-7a10-7cc2-9a3e-0b6c1d2e3f40';
const token = fc.stringMatching(/^[A-Za-z0-9_-]{16,64}$/);
const contSig = fc.stringMatching(/^[A-Za-z0-9_-]{16,64}$/);
const nat = fc.nat({ max: 1_000_000 });
const KNOWN: readonly string[] = SSE_FRAME_TYPES;

const frameArb = fc.oneof(
  fc.record({
    type: fc.constant('meta'),
    turnId: fc.constant(TURN_ID),
    step: fc.integer({ min: 1, max: 16 }),
    servedBy: fc.record({
      modelKey: fc.constantFrom('claude-haiku', 'ollama-local'),
      serverFallback: fc.boolean(),
    }),
    lease: token,
    stepsLeft: fc.integer({ min: 0, max: 16 }),
  }),
  fc.record({ type: fc.constant('delta'), text: fc.string({ minLength: 1, maxLength: 200 }) }),
  fc.record({ type: fc.constant('mood'), mood: fc.constantFrom('calm', 'warm', 'wry') }),
  fc.record({ type: fc.constant('quota'), seq: nat, receipt: token }),
  fc.record({ type: fc.constant('usage'), input: nat, output: nat, cacheRead: nat, cacheWrite: nat }),
  fc.record({
    type: fc.constant('done'),
    finishReason: fc.constantFrom('stop', 'length', 'refusal'),
    contSig,
  }),
  fc.record(
    {
      type: fc.constant('error'),
      kind: fc.constant('provider'),
      code: fc.constant('StreamDropped'),
      afterFirstToken: fc.boolean(),
      partialChars: nat,
      contSig,
    },
    { requiredKeys: ['type', 'kind', 'code', 'afterFirstToken'] },
  ),
  fc.record({
    type: fc.constant('safety'),
    level: fc.constantFrom('none', 'concern', 'crisis'),
    source: fc.constantFrom('relay-l0', 'relay-l2', 'output-check'),
    showCrisisCard: fc.boolean(),
  }),
  fc.record({
    type: fc.constant('replace'),
    reason: fc.constantFrom('refusal', 'output-safety'),
    text: fc.string(),
  }),
  fc.record({
    type: fc.constant('tool_call'),
    id: fc.constant('t1'),
    name: fc.constant('calendar'),
    args: fc.jsonValue(),
  }),
);

describe('SSE frame union', () => {
  test.prop([frameArb])('SG-RELAY-012 SPEC-005/P1 valid frames round-trip through JSON', (frame) => {
    const decoded = decodeFrame(JSON.parse(JSON.stringify(frame)));
    expect(decoded.kind).toBe('frame');
    if (decoded.kind === 'frame') expect(decoded.frame.type).toBe(frame.type);
  });

  test.prop([fc.stringMatching(/^[a-z_]{1,40}$/).filter((t) => !KNOWN.includes(t)), fc.jsonValue()])(
    'SG-RELAY-011 SPEC-005/P2 unknown frame types are skipped, never fatal',
    (type, payload) => {
      expect(decodeFrame({ type, payload })).toEqual({ kind: 'unknown', type });
    },
  );

  test.prop([fc.jsonValue()])(
    'SG-RELAY-012 SPEC-005/P2 decodeFrame never throws on arbitrary JSON',
    (value) => {
      expect(['frame', 'unknown', 'invalid']).toContain(decodeFrame(value).kind);
    },
  );

  test('invalid known frames report paths, not values', () => {
    expect(decodeFrame({ type: 'delta', text: 42 })).toEqual({ kind: 'invalid', paths: ['text'] });
  });

  test('SG-RELAY-001 meta must carry the lease and quota must carry the seq receipt', () => {
    const meta = {
      type: 'meta',
      turnId: TURN_ID,
      step: 1,
      servedBy: { modelKey: 'fixture', serverFallback: false },
    };
    expect(decodeFrame({ ...meta, stepsLeft: 3 }).kind).toBe('invalid');
    expect(decodeFrame({ type: 'quota', receipt: 'abcdefghijklmnop' }).kind).toBe('invalid');
  });

  test('SG-RELAY-010 error frames carry {kind, code} and never a message', () => {
    const frame = { type: 'error', kind: 'provider', code: 'Overloaded', afterFirstToken: false };
    expect(decodeFrame(frame).kind).toBe('frame');
    expect(decodeFrame({ ...frame, message: 'upstream echoed the prompt' }).kind).toBe('invalid');
  });

  test('SSE_FRAME_TYPES lists every member of the union', () => {
    const all: Record<SseFrame['type'], true> = {
      meta: true,
      mood: true,
      delta: true,
      tool_call: true,
      safety: true,
      replace: true,
      quota: true,
      usage: true,
      done: true,
      error: true,
    };
    expect([...SSE_FRAME_TYPES].sort()).toEqual(Object.keys(all).sort());
  });
});
