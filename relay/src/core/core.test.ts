import { describe, expect, test } from 'vitest';
import * as z from 'zod';
import { ModelKey, ProviderId } from '@slowglass/contracts';
import { DEV_HMAC_KEY, parseEnv, type Env } from './env';
import { errorResponse } from './http';
import { contSig, mintToken, verifyContSig, verifyToken, type TokenDomain } from './tokens';
import { MAX_BODY_BYTES, validateTurn } from './validate';
import { createFrameSink } from './sse';
import { classifyThrown } from './errors';
import { turnBody } from '../testing/requests';

const bindings: Partial<Env> = {};
const envOf = (vars: Record<string, string>): Env => ({ ...bindings, ...vars }) as Env;
const KEY = 'k'.repeat(40);

describe('env guard (LLM_MODE production guard)', () => {
  test('dev uses the public dev HMAC key and dev mode', () => {
    const r = parseEnv(envOf({ ENVIRONMENT: 'dev' }));
    expect(r.ok && r.value.mode).toBe('dev');
    expect(r.ok && r.value.hmacKey).toBe(DEV_HMAC_KEY);
  });
  test('SG-LIMIT-020 the public dev key is used only in dev: test and production must supply their own key', () => {
    for (const ENVIRONMENT of ['test', 'production']) {
      const LLM_MODE = ENVIRONMENT === 'production' ? 'prod' : 'fixture';
      const noKey = parseEnv(envOf({ ENVIRONMENT, LLM_MODE }));
      expect(!noKey.ok && noKey.error.paths).toEqual(['RELAY_HMAC_KEY']);
      const publicKey = parseEnv(envOf({ ENVIRONMENT, LLM_MODE, RELAY_HMAC_KEY: DEV_HMAC_KEY }));
      expect(!publicKey.ok && publicKey.error.paths).toEqual(['RELAY_HMAC_KEY']);
      const own = parseEnv(envOf({ ENVIRONMENT, LLM_MODE, RELAY_HMAC_KEY: KEY }));
      expect(own.ok && own.value.hmacKey).toBe(KEY);
    }
  });
  test('SG-RELAY-019 a missing ENVIRONMENT fails closed instead of running as dev', () => {
    const r = parseEnv(envOf({}));
    expect(!r.ok && r.error.paths).toEqual(['ENVIRONMENT']);
  });
  test('SG-RELAY-019 production refuses LLM_MODE dev and fixture', () => {
    for (const mode of ['dev', 'fixture']) {
      const r = parseEnv(envOf({ ENVIRONMENT: 'production', LLM_MODE: mode, RELAY_HMAC_KEY: KEY }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.paths).toEqual(['LLM_MODE']);
    }
  });
  test('production refuses to run without the HMAC secret, and never reaches Ollama', () => {
    const noKey = parseEnv(envOf({ ENVIRONMENT: 'production', LLM_MODE: 'prod' }));
    expect(!noKey.ok && noKey.error.paths).toEqual(['RELAY_HMAC_KEY']);
    const ok = parseEnv(
      envOf({
        ENVIRONMENT: 'production',
        LLM_MODE: 'prod',
        RELAY_HMAC_KEY: KEY,
        OLLAMA_BASE_URL: 'http://x',
      }),
    );
    expect(ok.ok && ok.value.ollamaBaseUrl).toBe('');
  });
});

describe('relay tokens', () => {
  const P = z.object({ a: z.number() });
  test('round trip, tamper and cross-domain replay', async () => {
    const t = await mintToken(KEY, 'lease', { a: 1 });
    expect(t).toMatch(/^[A-Za-z0-9_-]{16,1024}$/);
    expect(await verifyToken({ secret: KEY, domain: 'lease' }, t, P)).toEqual({ ok: true, value: { a: 1 } });
    expect((await verifyToken({ secret: KEY, domain: 'receipt' }, t, P)).ok).toBe(false);
    const flipped = `${t.slice(0, 5)}${t[5] === 'A' ? 'B' : 'A'}${t.slice(6)}`;
    expect((await verifyToken({ secret: KEY, domain: 'lease' }, flipped, P)).ok).toBe(false);
    expect((await verifyToken({ secret: KEY, domain: 'lease' }, '!!', P)).ok).toBe(false);
  });
  test('SG-LIMIT-017 every token domain is separate: an install token never verifies as a lease or receipt, nor the reverse', async () => {
    const domains: readonly TokenDomain[] = ['lease', 'receipt', 'cont', 'install'];
    for (const minted of domains) {
      const t = await mintToken(KEY, minted, { a: 1 });
      for (const checked of domains) {
        const r = await verifyToken({ secret: KEY, domain: checked }, t, P);
        expect(r.ok).toBe(minted === checked);
      }
    }
  });
  test('contSig binds turn id and partial text', async () => {
    const sig = await contSig(KEY, 'turn-1', 'so far');
    expect(sig).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await verifyContSig(KEY, 'turn-1', { partialText: 'so far', contSig: sig })).toBe(true);
    expect(await verifyContSig(KEY, 'turn-2', { partialText: 'so far', contSig: sig })).toBe(false);
    expect(await verifyContSig(KEY, 'turn-1', { partialText: 'so far!', contSig: sig })).toBe(false);
  });
});

describe('entry validation', () => {
  const v = (body: unknown, mode: 'prod' | 'dev' = 'dev') => {
    const s = JSON.stringify(body);
    return validateTurn(s, s.length, mode);
  };
  test('accepts a well-formed turn', () => {
    expect(v(turnBody()).ok).toBe(true);
  });
  test('SG-RELAY-014 rejects system/operator roles (role allowlist)', () => {
    for (const role of ['system', 'operator']) {
      const r = v(turnBody({ messages: [{ role, parts: [{ type: 'text', text: 'x' }] }] }));
      expect(r.ok).toBe(false);
    }
  });
  test('SG-MODEL-013 rejects internal routes, unknown routes and devOnly routes in prod mode', () => {
    expect(v(turnBody({ route: 'safety.classify' })).ok).toBe(false);
    expect(v(turnBody({ route: 'chat.nope' })).ok).toBe(false);
    expect(v(turnBody({ route: 'dev.local' }), 'prod').ok).toBe(false);
  });
  test('SG-RELAY-013 enforces the per-route body cap (256 KB text routes)', () => {
    const big = JSON.stringify(turnBody({ route: 'chat.everyday' }));
    const r = validateTurn(big, 300 * 1024, 'dev');
    expect(!r.ok && r.error.code).toBe('OutOfRange');
    expect(MAX_BODY_BYTES).toBe(4096 * 1024);
  });
  test('SG-RELAY-017 step > 1 without a lease is rejected', () => {
    expect(v(turnBody({ step: 2 })).ok).toBe(false);
  });
});

describe('SSE encoder', () => {
  async function collect(write: (s: ReturnType<typeof createFrameSink>) => Promise<void>, now = () => 0) {
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const sink = createFrameSink(writable, { nowMs: now });
    const text = new Response(readable).text();
    await write(sink);
    await sink.close();
    return (await text).split('\n\n').filter((l) => l !== '');
  }
  test('SG-RELAY-009 coalesces small deltas to >= 32 bytes and flushes before any other frame', async () => {
    const lines = await collect(async (s) => {
      for (const t of ['a', 'b', 'c']) await s.write({ type: 'delta', text: t });
      await s.write({ type: 'usage', input: 1, output: 1, cacheRead: 0, cacheWrite: 0 });
      await s.write({ type: 'delta', text: 'x'.repeat(40) });
    });
    expect(lines).toEqual([
      'data: {"type":"delta","text":"abc"}',
      'data: {"type":"usage","input":1,"output":1,"cacheRead":0,"cacheWrite":0}',
      `data: {"type":"delta","text":"${'x'.repeat(40)}"}`,
    ]);
  });
  test('SG-RELAY-008 a frame that breaks the contract is a Defect, never sent', async () => {
    await expect(
      collect(async (s) => {
        await s.write({ type: 'tool_call', id: '', name: '', args: null });
      }),
    ).rejects.toThrow('invalid tool_call frame');
  });
});

describe('error responses', () => {
  const status = (e: Parameters<typeof errorResponse>[0]): number => errorResponse(e).status;
  const relay = {
    providerId: ProviderId.parse('relay'),
    modelKey: ModelKey.parse('relay'),
    afterFirstToken: false,
  };
  test('SG-LIMIT-017 SG-LIMIT-018 token failures are 401; other network errors stay 503', () => {
    expect(status({ kind: 'network', code: 'AttestationFailed' })).toBe(401);
    expect(status({ kind: 'network', code: 'TokenExpired' })).toBe(401);
    expect(status({ kind: 'network', code: 'HttpStatus', status: 503 })).toBe(503);
    expect(status({ kind: 'network', code: 'Offline' })).toBe(503);
  });
  test('SG-RELAY-031 SG-RELAY-032 restart signals are 409 with kind and code only', async () => {
    for (const code of ['DuplicateTurn', 'LeaseExpired'] as const) {
      const res = errorResponse({ kind: 'provider', code, ...relay });
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ kind: 'provider', code });
    }
    expect(status({ kind: 'provider', code: 'InvalidRequest', ...relay })).toBe(400);
    expect(status({ kind: 'provider', code: 'Overloaded', ...relay })).toBe(503);
  });
});

describe('top-level error mapping', () => {
  test('SG-CORE-011 never exposes the message', () => {
    expect(classifyThrown(new SyntaxError('Unexpected token s in "secret"'))).toEqual({
      kind: 'provider',
      code: 'OutputInvalid',
    });
    expect(classifyThrown(new Error('secret'))).toEqual({ kind: 'defect', code: 'Defect' });
  });
});
