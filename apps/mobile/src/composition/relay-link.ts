/**
 * The app's one link to the relay (O-owned; proposed in PRs #18 and #23). Pure wiring, no Expo import, so
 * the same graph runs on the phone (`expo/fetch`, the OS secure store) and in Node against `wrangler dev`.
 *
 *   install token store ─► createInstallTokenSource ─► withInstallToken(source, fetch) ─► relay provider
 *
 * - Identity is the anonymous install pass (SPEC-006 SG-LIMIT-034..037): the first relay request registers,
 *   later ones refresh silently, a 401 is repaired and retried once. No account, no sign-in, no prompt.
 *   The wrapper owns the `Authorization` header, so the provider is built without `installToken`.
 * - A chat session is a UUIDv7 id and its start time; it rolls over after 30 minutes without a relay turn
 *   (SG-RELAY-046; the same idle time the relay's session grace uses, relay/config/limits.ts).
 * - Relay-only frames (`safety`, `quota`, `mood`, `replace`, and the `contSig` on `done` / `error`) reach
 *   the chat feature through `onFrame` (SG-RELAY-026).
 * Data structure: one held session and a Set of listeners. @complexity time O(listeners) per frame, space O(1)
 */
import {
  EpochMs,
  SessionId,
  TurnId,
  type InstallTier,
  type ModelKey,
  type SseFrame,
} from '@slowglass/contracts';
import type { Clock, IdGen, ModelProvider, Result, ValidationError } from '@slowglass/core';
import {
  createInstallTokenSource,
  withInstallToken,
  type IdentityFetch,
  type InstallTokenStore,
} from '../platform/attest/index';
import type { FetchInit, FetchLike, FetchResponseLike, RelaySession } from '../platform/models/relay/index';
import type { RelayFrameListener, RelayLink } from '../shared/lib/index';
import { MODEL_FACTORIES } from './adapters.manifest';

/** A new session starts after this long without a relay turn (mirrors `sessionIdleMs` on the relay). */
export const SESSION_IDLE_MS = 30 * 60_000;

/**
 * How long one identity exchange (challenge, register or refresh, body included) may take. The turn's own
 * deadline does not cover it (the token is fetched before the turn request), so without this a relay that
 * accepts the connection and never answers would keep the letter "sending" until the Pane closes.
 */
export const IDENTITY_TIMEOUT_MS = 15_000;

/**
 * The slice of WinterCG fetch the identity exchange (GET / POST, small JSON) and the turn stream (POST,
 * abortable, streamed body) both use. `expo/fetch` on the phone, Node's fetch in the live test.
 */
export type RelayFetch = (
  url: string,
  init: {
    readonly method: 'GET' | 'POST';
    readonly headers: Readonly<Record<string, string>>;
    readonly body?: string;
    readonly signal?: AbortSignal;
  },
) => Promise<FetchResponseLike>;

export interface RelayLinkDeps {
  readonly origin: string;
  readonly personaVersion: string;
  readonly fetch: RelayFetch;
  readonly tokens: InstallTokenStore;
  readonly clock: Pick<Clock, 'now'>;
  readonly idGen: IdGen;
  /** The key handed to `provider.stream`; the relay chooses the real model per route. */
  readonly model: ModelKey;
}

/** The running session, or a fresh one after the idle time. Every relay request counts as activity. */
export function createSessionClock(clock: Pick<Clock, 'now'>, idGen: IdGen): () => RelaySession {
  const state: { session: RelaySession | null; lastAt: number } = { session: null, lastAt: 0 };
  return () => {
    const now = clock.now();
    if (state.session === null || now - state.lastAt >= SESSION_IDLE_MS || now < state.lastAt) {
      state.session = { sessionId: SessionId.parse(idGen.uuidv7()), sessionStartedAt: EpochMs.parse(now) };
    }
    state.lastAt = now;
    return state.session;
  };
}

/**
 * One identity request, abandoned after IDENTITY_TIMEOUT_MS even if the fetch ignores its abort signal. The
 * token source reads the rejection as unreachable (`Offline`), so the turn ends as "in the post".
 */
function boundedIdentity(fetch: RelayFetch): IdentityFetch {
  return async (url, init) => {
    const ac = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<never>((_, fail) => {
      timer = setTimeout(() => {
        ac.abort();
        fail(new Error('identity exchange timed out'));
      }, IDENTITY_TIMEOUT_MS);
    });
    try {
      const res = await Promise.race([fetch(url, { ...init, signal: ac.signal }), timedOut]);
      const text = await Promise.race([res.text(), timedOut]);
      return { status: res.status, text: () => Promise.resolve(text) };
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createRelayLink(d: RelayLinkDeps): Result<RelayLink, ValidationError> {
  const identity = boundedIdentity(d.fetch);
  const turn: FetchLike = (url, init: FetchInit) => d.fetch(url, init);
  const source = createInstallTokenSource({
    fetch: identity,
    store: d.tokens,
    clock: d.clock,
    origin: d.origin,
  });
  const listeners = new Set<RelayFrameListener>();
  const observe = (turnId: TurnId, frame: SseFrame): void => {
    for (const listener of listeners) listener(turnId, frame);
  };
  const built = MODEL_FACTORIES.relay(
    { origin: d.origin, personaVersion: d.personaVersion },
    {
      fetch: withInstallToken(source, turn),
      session: createSessionClock(d.clock, d.idGen),
      newTurnId: () => TurnId.parse(d.idGen.uuidv7()),
      observe,
    },
  );
  if (!built.ok) return built;
  const provider: ModelProvider = built.value;
  return {
    ok: true,
    value: {
      provider,
      model: d.model,
      onFrame(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      async installTier(): Promise<InstallTier | null> {
        const held = await d.tokens.load();
        return held.ok ? (held.value?.tier ?? null) : null;
      },
    },
  };
}
