/** Install-token verification (SPEC-006 SG-LIMIT-016..020), in workerd with real WebCrypto. */
import { env } from 'cloudflare:workers';
import { describe, expect, test } from 'vitest';
import { InstallId } from '@slowglass/contracts';
import { DEV_HMAC_KEY, parseEnv, type Env, type RelayConfig } from '../../core/env';
import { mintToken, verifyToken } from '../../core/tokens';
import { checkLease, mintLease, mintReceipt, ReceiptPayload } from '../lease/index';
import {
  INSTALL_TOKEN_TTL_MS,
  InstallTokenPayload,
  mintDevInstallToken,
  mintInstallToken,
  readInstallToken,
  relayAudience,
  verifyInstallToken,
} from './index';

const PUBLIC_DEV_HMAC_KEY = DEV_HMAC_KEY;

const NOW = 1_765_000_000_000;
const SECRET = 'test-only-relay-hmac-key-0123456789abcdef';
const dev: Pick<RelayConfig, 'environment' | 'hmacKey'> = { environment: 'dev', hmacKey: SECRET };
const prod: Pick<RelayConfig, 'environment' | 'hmacKey'> = { environment: 'production', hmacKey: SECRET };
const IID = InstallId.parse('a'.repeat(64));

const bearer = (t: string): string => `Bearer ${t}`;
const notAttested = { ok: false, error: { kind: 'network', code: 'AttestationFailed' } };

describe('install token', () => {
  test('SG-LIMIT-016 a valid token verifies to its install id and tier', async () => {
    const t = await mintInstallToken(dev, { iid: IID, tier: 'probation', nowMs: NOW });
    expect(await verifyInstallToken(dev, bearer(t), NOW + 1)).toEqual({
      ok: true,
      value: { iid: IID, tier: 'probation', exp: NOW + INSTALL_TOKEN_TTL_MS },
    });
  });

  test('SG-LIMIT-018 an expired token is TokenExpired (expiry is exclusive)', async () => {
    const t = await mintInstallToken(dev, { iid: IID, tier: 'free', nowMs: NOW, ttlMs: 1_000 });
    expect(await verifyInstallToken(dev, bearer(t), NOW + 999)).toMatchObject({ ok: true });
    const r = await verifyInstallToken(dev, bearer(t), NOW + 1_000);
    expect(r).toMatchObject({ ok: false, error: { kind: 'network', code: 'TokenExpired' } });
  });

  test('SG-LIMIT-024 readInstallToken reports a genuine expired token as expired, and a forged one never', async () => {
    const t = await mintInstallToken(dev, { iid: IID, tier: 'free', nowMs: NOW, ttlMs: 1_000 });
    expect(await readInstallToken(dev, bearer(t), NOW + 999)).toMatchObject({
      ok: true,
      value: { iid: IID, expired: false },
    });
    expect(await readInstallToken(dev, bearer(t), NOW + 10 * INSTALL_TOKEN_TTL_MS)).toMatchObject({
      ok: true,
      value: { iid: IID, tier: 'free', expired: true },
    });
    const flipped = `${t.slice(0, 5)}${t[5] === 'A' ? 'B' : 'A'}${t.slice(6)}`;
    const wrongAud = await mintInstallToken(prod, { iid: IID, tier: 'free', nowMs: NOW, ttlMs: 1_000 });
    for (const bad of [null, bearer(flipped), bearer(wrongAud)])
      expect(await readInstallToken(dev, bad, NOW + 10 * INSTALL_TOKEN_TTL_MS)).toMatchObject(notAttested);
  });

  test('SG-LIMIT-017 a token for another audience is refused, even with the same key', async () => {
    const t = await mintInstallToken(prod, { iid: IID, tier: 'member', nowMs: NOW });
    expect(relayAudience(prod)).not.toBe(relayAudience(dev));
    expect(await verifyInstallToken(dev, bearer(t), NOW)).toMatchObject(notAttested);
    // Wrong audience AND expired: reported as not attested, never as a refreshable expiry.
    expect(await verifyInstallToken(dev, bearer(t), NOW + 2 * INSTALL_TOKEN_TTL_MS)).toMatchObject(
      notAttested,
    );
  });

  test('SG-LIMIT-017 missing, malformed, tampered and wrongly-keyed tokens are refused', async () => {
    const t = await mintInstallToken(dev, { iid: IID, tier: 'probation', nowMs: NOW });
    const flip = (s: string, i: number): string =>
      `${s.slice(0, i)}${s[i] === 'A' ? 'B' : 'A'}${s.slice(i + 1)}`;
    const other = await mintInstallToken(
      { environment: 'dev', hmacKey: 'another-relay-key-0123456789abcdefghij' },
      { iid: IID, tier: 'probation', nowMs: NOW },
    );
    const bad: (string | null)[] = [
      null,
      '',
      t, // no scheme
      `Basic ${t}`,
      `Bearer  ${t}`,
      bearer(`${t}!`),
      bearer('short'),
      bearer(flip(t, 5)), // payload byte
      bearer(flip(t, t.length - 3)), // MAC byte
      bearer(other),
    ];
    for (const h of bad) expect(await verifyInstallToken(dev, h, NOW)).toMatchObject(notAttested);
  });

  test('SG-LIMIT-017 leases and receipts never verify as install tokens, nor the reverse', async () => {
    const lease = await mintLease(SECRET, {
      v: 1,
      iid: IID,
      turnId: 't',
      sessionId: 's',
      stepsLeft: 3,
      step: 2,
      seq: 1,
      exp: NOW + 60_000,
    });
    const receipt = await mintReceipt(SECRET, {
      v: 1,
      iid: IID,
      turnId: 't',
      seq: 1,
      est: 0,
      actual: 0,
      ts: NOW,
    });
    // Even a payload shaped exactly like an install token, signed with the relay key under the lease or
    // receipt domain, is refused: the `install` domain tag is part of the MAC.
    const payload = {
      v: 1,
      aud: relayAudience(dev),
      iid: IID,
      tier: 'member',
      iat: NOW,
      exp: NOW + 60_000,
    };
    const shaped = [await mintToken(SECRET, 'lease', payload), await mintToken(SECRET, 'receipt', payload)];
    for (const t of [lease, receipt, ...shaped])
      expect(await verifyInstallToken(dev, bearer(t), NOW)).toMatchObject(notAttested);
    // The reverse: an install token is neither a lease nor a receipt, even before the payload is parsed.
    const install = await mintInstallToken(dev, { iid: IID, tier: 'probation', nowMs: NOW });
    const asLease = await checkLease(SECRET, install, { turnId: 't', sessionId: 's', step: 2, nowMs: NOW });
    expect(asLease.ok).toBe(false);
    for (const domain of ['lease', 'receipt', 'cont'] as const)
      expect((await verifyToken({ secret: SECRET, domain }, install, InstallTokenPayload)).ok).toBe(false);
    expect((await verifyToken({ secret: SECRET, domain: 'receipt' }, install, ReceiptPayload)).ok).toBe(
      false,
    );
    expect((await verifyToken({ secret: SECRET, domain: 'install' }, install, InstallTokenPayload)).ok).toBe(
      true,
    );
  });

  test('SG-LIMIT-020 the public dev key is honoured only when ENVIRONMENT is dev', async () => {
    const devKey = { environment: 'dev', hmacKey: PUBLIC_DEV_HMAC_KEY } as const;
    const t = await mintInstallToken(devKey, { iid: IID, tier: 'probation', nowMs: NOW });
    expect(await verifyInstallToken(devKey, bearer(t), NOW)).toMatchObject({ ok: true });
    for (const environment of ['test', 'production'] as const) {
      const cfg = { environment, hmacKey: PUBLIC_DEV_HMAC_KEY };
      const own = await mintInstallToken(cfg, { iid: IID, tier: 'probation', nowMs: NOW });
      expect(await verifyInstallToken(cfg, bearer(own), NOW)).toMatchObject(notAttested);
    }
  });

  test('SG-LIMIT-020 the dev key the gate refuses outside dev is the one parseEnv falls back to in dev', () => {
    const base = env as unknown as Env;
    const noSecret: Env = {
      ENVIRONMENT: 'dev',
      INSTALL: base.INSTALL,
      HOUSEHOLD: base.HOUSEHOLD,
      SPEND: base.SPEND,
      REPORT: base.REPORT,
      TALLY: base.TALLY,
    };
    const cfg = parseEnv(noSecret);
    expect(cfg.ok && cfg.value.hmacKey).toBe(PUBLIC_DEV_HMAC_KEY);
  });

  test('SG-LIMIT-020 the dev path mints a fresh probation install only in dev', async () => {
    const a = await mintDevInstallToken(dev, NOW);
    const b = await mintDevInstallToken(dev, NOW);
    if (!a.ok || !b.ok) throw new Error('dev mint failed');
    expect(a.value.iid).toMatch(/^[0-9a-f]{64}$/);
    expect(a.value.iid).not.toBe(b.value.iid);
    expect(await verifyInstallToken(dev, bearer(a.value.token), NOW)).toMatchObject({
      ok: true,
      value: { iid: a.value.iid, tier: 'probation' },
    });
    for (const environment of ['test', 'production'] as const)
      expect(await mintDevInstallToken({ environment, hmacKey: SECRET }, NOW)).toEqual({
        ok: false,
        error: { kind: 'platform', code: 'NotSupported' },
      });
  });
});
