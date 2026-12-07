/**
 * A fetch wrapper that owns the `Authorization` header of relay requests (SPEC-006 SG-LIMIT-036). Owner: W5.
 *
 * It asks the `InstallTokenSource` for a token before each request (first use registers, a nearly-due
 * token is refreshed), and when the relay answers 401 it repairs the token and sends the same request
 * once more:
 *   TokenExpired      → refresh, retry once;
 *   AttestationFailed → register again, retry once.
 * Never more than one retry per request, so it cannot loop. When no token can be had (offline, relay
 * down) the request goes out without one: the caller then sees its ordinary transport error or the relay's
 * 401, and maps it as it always does. Nothing here throws on its own account or shows anything.
 *
 * The request and response shapes are the structural slice of WinterCG fetch that the relay model adapter
 * uses, so `withInstallToken(source, expoFetch)` drops into its `fetch` dependency unchanged.
 * @complexity time O(1) extra per request (plus at most one register/refresh exchange); space O(401 body)
 */
import * as z from 'zod';
import { INSTALL_TOKEN_HEADER, INSTALL_TOKEN_SCHEME } from '@slowglass/contracts';
import { fromPromise, parseJsonAt } from '@slowglass/core';
import type { InstallTokenSource, TokenRejection } from './install-token-source';

export interface TokenFetchResponse {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  readonly body: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
}

export interface TokenFetchInit {
  readonly headers: Readonly<Record<string, string>>;
}

export type TokenFetch<I extends TokenFetchInit> = (url: string, init: I) => Promise<TokenFetchResponse>;

/**
 * For a caller that needs a non-null token value before it will call fetch at all: the wrapper replaces
 * the header, so this placeholder never leaves the device.
 */
export const INSTALL_TOKEN_PENDING = 'pending';

const Rejection = z.object({ code: z.enum(['TokenExpired', 'AttestationFailed']) });

/** The same request with the header set to `token`, or removed when there is none. */
function withToken<I extends TokenFetchInit>(init: I, token: string | null): I {
  const rest = Object.fromEntries(
    Object.entries(init.headers).filter(([name]) => name.toLowerCase() !== INSTALL_TOKEN_HEADER),
  );
  const headers =
    token === null ? rest : { ...rest, [INSTALL_TOKEN_HEADER]: `${INSTALL_TOKEN_SCHEME} ${token}` };
  return { ...init, headers };
}

interface Refused {
  readonly code: TokenRejection | null;
  /** The 401 with its body readable again (it was consumed to find the code). */
  readonly replay: TokenFetchResponse;
}

async function readRefusal(res: TokenFetchResponse): Promise<Refused> {
  const text = await fromPromise(
    () => res.text(),
    () => null,
  );
  const body = text.ok ? text.value : '';
  const parsed = parseJsonAt(Rejection, body, 'http');
  const replay: TokenFetchResponse = {
    status: res.status,
    headers: res.headers,
    body: null,
    text: () => Promise.resolve(body),
  };
  return { code: parsed.ok ? parsed.value.code : null, replay };
}

export function withInstallToken<I extends TokenFetchInit>(
  source: InstallTokenSource,
  fetch: TokenFetch<I>,
): TokenFetch<I> {
  return async (url, init) => {
    const first = await source.token();
    const res = await fetch(url, withToken(init, first.ok ? first.value : null));
    if (res.status !== 401 || !first.ok) return res;
    const refused = await readRefusal(res);
    if (refused.code === null) return refused.replay;
    const renewed = await source.renew(refused.code, first.value);
    if (!renewed.ok) return refused.replay;
    // The one retry. Whatever it answers is final.
    return fetch(url, withToken(init, renewed.value));
  };
}
