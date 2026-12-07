/**
 * Relay-minted HMAC tokens (06 §5.3, §5.5): install tokens, leases, receipts and continuation signatures.
 * One format: base64url(payload ‖ HMAC-SHA-256(key, domain ‖ payload)), so a token is a single RelayToken
 * string with no separator. The domain tag stops a token of one kind verifying as another: a lease is never
 * a receipt, and an install token is never a lease or a receipt (nor the reverse). WebCrypto only (workerd).
 */
import type * as z from 'zod';
import { err, parseJsonAt, type Result, type ValidationError } from '@slowglass/core';

export type TokenDomain = 'lease' | 'receipt' | 'cont' | 'install' | 'challenge';

const enc = new TextEncoder();
const dec = new TextDecoder();
const MAC_BYTES = 32;

const keyCache = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string): Promise<CryptoKey> {
  const hit = keyCache.get(secret);
  if (hit !== undefined) return hit;
  const k = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
  keyCache.set(secret, k);
  return k;
}

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
  const bin = atob(s.replaceAll('-', '+').replaceAll('_', '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const concat = (a: Uint8Array, b: Uint8Array): Uint8Array => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
};

async function mac(secret: string, domain: TokenDomain, payload: Uint8Array): Promise<Uint8Array> {
  const sig = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    concat(enc.encode(`${domain}:`), payload),
  );
  return new Uint8Array(sig);
}

/** Signs a JSON payload. @complexity time O(payload) space O(payload) */
export async function mintToken(secret: string, domain: TokenDomain, payload: unknown): Promise<string> {
  const body = enc.encode(JSON.stringify(payload));
  return b64url(concat(body, await mac(secret, domain, body)));
}

const invalidToken: ValidationError = {
  kind: 'validation',
  code: 'SchemaMismatch',
  boundary: 'worker-request',
  paths: ['token'],
};

/**
 * Verifies the MAC (constant time via WebCrypto verify), then parses the payload with `schema`.
 * @complexity time O(token) space O(token)
 */
export async function verifyToken<S extends z.ZodType>(
  key: { readonly secret: string; readonly domain: TokenDomain },
  token: string,
  schema: S,
): Promise<Result<z.output<S>, ValidationError>> {
  const { secret, domain } = key;
  const raw = fromB64url(token);
  if (raw === null || raw.length <= MAC_BYTES) return err(invalidToken);
  const body = raw.subarray(0, raw.length - MAC_BYTES);
  const sig = raw.subarray(raw.length - MAC_BYTES);
  const data = concat(enc.encode(`${domain}:`), body);
  const good = await crypto.subtle.verify('HMAC', await hmacKey(secret), sig, data);
  if (!good) return err(invalidToken);
  return parseJsonAt(schema, dec.decode(body), 'worker-request');
}

/**
 * A keyed, truncated hash of the caller's network address for the registration window (SPEC-006
 * SG-LIMIT-030): HMAC-SHA-256 under its own domain tag, 16 bytes as hex. `scope` (the UTC day) is mixed in,
 * so the same address gives unrelated keys on different days. One-way without the relay key; the address
 * itself is never stored or logged.
 * @complexity time O(1) space O(1)
 */
export async function addressKey(secret: string, scope: string, address: string): Promise<string> {
  const sig = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    enc.encode(`regip:${scope}:${address}`),
  );
  return Array.from(new Uint8Array(sig).subarray(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** contSig = HMAC(k, turnId ‖ sha256(partialText)) (06 §4.2), 43 base64url chars. */
export async function contSig(secret: string, turnId: string, partialText: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(partialText)));
  return b64url(await mac(secret, 'cont', concat(enc.encode(turnId), digest)));
}

/** Constant-time check of a device-supplied contSig. */
export async function verifyContSig(
  secret: string,
  turnId: string,
  c: { readonly partialText: string; readonly contSig: string },
): Promise<boolean> {
  const sig = fromB64url(c.contSig);
  if (sig?.length !== MAC_BYTES) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(c.partialText)));
  const data = concat(enc.encode('cont:'), concat(enc.encode(turnId), digest));
  return crypto.subtle.verify('HMAC', await hmacKey(secret), sig, data);
}
