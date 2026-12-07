/**
 * The device's anonymous relay identity (SPEC-006 SG-LIMIT-034..037; 06 §5.2). Owner: W5.
 *
 * There is no account, no sign-up and no sign-in. The first time the app needs the relay it fetches a
 * challenge and registers; the relay answers with a random install id and a 24 h install token. From then
 * on the token is refreshed silently, before it expires, and again if the relay ever says it has expired.
 * Nothing here can show UI or ask the person for anything: every failure is a typed value, and the caller
 * treats it as the ordinary "can't reach the relay" case.
 *
 * Build #1 sends no attestation evidence (the relay puts every install on the probation tier). W5-S2 adds
 * the App Attest / Play Integrity evidence to the register body here, behind the same interface.
 *
 * Timing uses the device clock only: the token's age is measured from when it was received, against the
 * lifetime the relay stated, so a wrong device clock cannot make a fresh token look expired for long (a
 * clock that jumped backwards simply triggers one refresh).
 *
 * Data structure: one held token and a promise chain that serialises register / refresh, so concurrent
 * callers share one network exchange. @complexity time O(1) per call, at most 2 requests; space O(1)
 */
import {
  ChallengeResponse,
  INSTALL_TOKEN_HEADER,
  INSTALL_TOKEN_SCHEME,
  RefreshResponse,
  RegisterResponse,
  RELAY_ROUTES,
} from '@slowglass/contracts';
import {
  err,
  fromPromise,
  ok,
  parseJsonAt,
  type AsyncResult,
  type Clock,
  type NetworkError,
  type Result,
  type StorageError,
} from '@slowglass/core';
import type * as z from 'zod';
import type { InstallTokenStore, StoredInstallToken } from './install-token-store';

export interface IdentityResponse {
  readonly status: number;
  text(): Promise<string>;
}

export interface IdentityInit {
  readonly method: 'GET' | 'POST';
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
}

/** `expo/fetch` (or the platform fetch) in the app; a fake in tests. */
export type IdentityFetch = (url: string, init: IdentityInit) => Promise<IdentityResponse>;

export interface InstallTokenDeps {
  readonly fetch: IdentityFetch;
  readonly store: InstallTokenStore;
  readonly clock: Pick<Clock, 'now'>;
  /** Relay origin, the same one the relay model adapter uses. */
  readonly origin: string;
}

/** The relay's two 401 codes for an install token (SPEC-006 SG-LIMIT-017/018). */
export type TokenRejection = 'TokenExpired' | 'AttestationFailed';
export type InstallTokenError = NetworkError | StorageError;

export interface InstallTokenSource {
  /** The token held in memory right now, or null before the first `token()`. Never triggers I/O. */
  current(): string | null;
  /** A token to send: registers on first use, refreshes when it is nearly due. No user action, ever. */
  token(): AsyncResult<string, InstallTokenError>;
  /**
   * The relay refused `rejected` with `code`: refresh (TokenExpired) or register again
   * (AttestationFailed), once. Returns the token to retry with.
   */
  renew(code: TokenRejection, rejected: string): AsyncResult<string, InstallTokenError>;
}

/** Refresh once four fifths of the lifetime have passed (about 19 h of 24 h). */
export const REFRESH_AT_FRACTION = 0.8;
/** At most one new registration a minute: a build the relay keeps rejecting must not farm installs. */
export const REGISTER_MIN_INTERVAL_MS = 60_000;

const OFFLINE: NetworkError = { kind: 'network', code: 'Offline' };
const PROTOCOL: NetworkError = { kind: 'network', code: 'ProtocolError' };
const NOT_ATTESTED: NetworkError = { kind: 'network', code: 'AttestationFailed', status: 401 };
const JSON_HEADERS = { 'content-type': 'application/json', accept: 'application/json' } as const;

type Token = Result<string, InstallTokenError>;

class Source implements InstallTokenSource {
  private held: StoredInstallToken | null = null;
  private loaded = false;
  private registeredAt: number | null = null;
  private tail: Promise<unknown> = Promise.resolve();
  private readonly deps: InstallTokenDeps;

  constructor(deps: InstallTokenDeps) {
    this.deps = deps;
  }

  current(): string | null {
    return this.held?.token ?? null;
  }

  token(): Promise<Token> {
    return this.serial(async () => {
      const held = await this.load();
      if (!held.ok) return held;
      if (held.value === null) return this.register();
      if (!this.due(held.value)) return ok(held.value.token);
      const r = await this.refresh(held.value);
      if (r.ok) return r;
      // The relay no longer knows this install: start again. Unreachable: send the token we have (a
      // crisis turn is still admitted on an expired one, SG-LIMIT-024).
      return r.error.code === 'AttestationFailed' ? this.register() : ok(held.value.token);
    });
  }

  renew(code: TokenRejection, rejected: string): Promise<Token> {
    return this.serial(async () => {
      const held = await this.load();
      if (!held.ok) return held;
      // A concurrent caller already renewed it.
      if (held.value !== null && held.value.token !== rejected) return ok(held.value.token);
      if (held.value === null || code === 'AttestationFailed') return this.register();
      const r = await this.refresh(held.value);
      return !r.ok && r.error.code === 'AttestationFailed' ? this.register() : r;
    });
  }

  /** Runs `run` after every earlier call has finished; never rejects. */
  private serial(run: () => Promise<Token>): Promise<Token> {
    const next = this.tail.then(run, run);
    this.tail = next.catch(() => undefined);
    return next;
  }

  private url(path: string): string {
    return `${this.deps.origin.replace(/\/$/, '')}${path}`;
  }

  private async load(): AsyncResult<StoredInstallToken | null, StorageError> {
    if (this.loaded) return ok(this.held);
    const r = await this.deps.store.load();
    if (!r.ok) return r;
    this.held = r.value;
    this.loaded = true;
    return ok(this.held);
  }

  private due(t: StoredInstallToken): boolean {
    const age = this.deps.clock.now() - t.receivedAt;
    return age < 0 || age >= t.ttlMs * REFRESH_AT_FRACTION;
  }

  /** One request, its status and body as values. A rejected fetch is `Offline`. */
  private async call<S extends z.ZodType>(
    path: string,
    init: IdentityInit,
    schema: S,
  ): AsyncResult<z.infer<S>, NetworkError> {
    const res = await fromPromise(
      async () => {
        const r = await this.deps.fetch(this.url(path), init);
        return { status: r.status, text: await r.text() };
      },
      () => OFFLINE,
    );
    if (!res.ok) return res;
    if (res.value.status === 401) return err(NOT_ATTESTED);
    if (res.value.status !== 200)
      return err({ kind: 'network', code: 'HttpStatus', status: res.value.status });
    const body = parseJsonAt(schema, res.value.text, 'http');
    return body.ok ? ok(body.value) : err(PROTOCOL);
  }

  /** Keeps the token in memory even if the secure store cannot be written: this launch still works. */
  private async keep(t: StoredInstallToken): Promise<Token> {
    this.held = t;
    this.loaded = true;
    await this.deps.store.save(t);
    return ok(t.token);
  }

  private async register(): Promise<Token> {
    const now = this.deps.clock.now();
    if (this.registeredAt !== null && now - this.registeredAt < REGISTER_MIN_INTERVAL_MS)
      return err(NOT_ATTESTED);
    const { challenge, register } = RELAY_ROUTES;
    const c = await this.call(
      challenge.path,
      { method: challenge.method, headers: JSON_HEADERS },
      ChallengeResponse,
    );
    if (!c.ok) return c;
    const body = JSON.stringify({ v: 1, challenge: c.value.challenge });
    const r = await this.call(
      register.path,
      { method: register.method, headers: JSON_HEADERS, body },
      RegisterResponse,
    );
    if (!r.ok) return r;
    this.registeredAt = this.deps.clock.now();
    const { installId, token, tier, ttlMs } = r.value;
    return this.keep({ v: 1, installId, token, tier, receivedAt: this.registeredAt, ttlMs });
  }

  private async refresh(held: StoredInstallToken): Promise<Token> {
    const { refresh } = RELAY_ROUTES;
    const headers = { ...JSON_HEADERS, [INSTALL_TOKEN_HEADER]: `${INSTALL_TOKEN_SCHEME} ${held.token}` };
    const r = await this.call(refresh.path, { method: refresh.method, headers }, RefreshResponse);
    if (!r.ok) return r;
    const { token, tier, ttlMs } = r.value;
    return this.keep({ ...held, token, tier, receivedAt: this.deps.clock.now(), ttlMs });
  }
}

export function createInstallTokenSource(deps: InstallTokenDeps): InstallTokenSource {
  return new Source(deps);
}
