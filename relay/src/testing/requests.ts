/** Test builders for relay requests (test-only: lives under testing/). */
import { InstallId } from '@slowglass/contracts';
import { mintInstallToken } from '../admission/index';
import type { RelayConfig } from '../core/env';

let turnCounter = 0;

/** A fresh, valid UUIDv7 per call so admission dedupe never collides across tests. */
export function uuid7(): string {
  turnCounter += 1;
  const tail = turnCounter.toString(16).padStart(12, '0');
  return `019aef3c-7a10-7cc2-9a3e-${tail}`;
}

export const SESSION = '019aef3c-7a10-7cc2-8a3e-000000000001';

export function turnBody(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    route: 'dev.local',
    personaVersion: '0.2.0',
    sessionId: SESSION,
    sessionStartedAt: 1_765_000_000_000,
    messages: [{ role: 'user', parts: [{ type: 'text', text: 'Good evening, Hollis.' }] }],
    clientTurnId: uuid7(),
    step: 1,
    recipients: [],
    ...over,
  };
}

/** A fresh random install id (64 lowercase hex) per call, so Durable Object state never leaks across tests. */
export const freshIid = (): InstallId =>
  InstallId.parse(
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(''),
  );

/**
 * An `Authorization` header value for a dev install: what `POST /v1/dev/install-token` hands out, minted
 * directly. `nowMs` must come from the clock the code under test reads.
 */
export async function devAuthorization(
  cfg: Pick<RelayConfig, 'environment' | 'hmacKey'>,
  nowMs: number,
  over: { readonly iid?: InstallId; readonly ttlMs?: number } = {},
): Promise<string> {
  const iid = over.iid ?? freshIid();
  const ttl = over.ttlMs === undefined ? {} : { ttlMs: over.ttlMs };
  return `Bearer ${await mintInstallToken(cfg, { iid, tier: 'probation', nowMs, ...ttl })}`;
}
