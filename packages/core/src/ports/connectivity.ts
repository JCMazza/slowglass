/**
 * Connectivity port (SPEC-025 §6.1 and §6.2.2, folded into core v0 by M0). The adapter (`platform/net`)
 * feeds NetInfo link events plus our own direct-fetch `/v1/health` probe into the pure `deriveReach`.
 * Rules: a real successful relay call beats any probe; only `isConnected === false` means offline; `null`
 * means unknown, never offline; NetInfo never probes (no third-party reachability host, for privacy).
 */
import type { AbortSignalLike } from './abort';

export type Reach =
  /** No link, including airplane mode. */
  | { readonly kind: 'offline' }
  /** Link up but the internet is not getting through: our probe got 2xx/3xx with a wrong body twice. */
  | { readonly kind: 'portal' }
  /** Android says "not validated" and our probe has not confirmed it: one real send and one probe allowed. */
  | { readonly kind: 'portal-suspect' }
  /** slow: 2g/3g, or p50 time-to-first-byte of the last 5 calls above 3 s. */
  | { readonly kind: 'online'; readonly slow: boolean }
  /** The OS says the internet is fine, but the probe and the last real call failed. */
  | { readonly kind: 'relay-unreachable' }
  /** No evidence yet: be optimistic, the send is the probe. */
  | { readonly kind: 'unknown' };
export type ReachKind = Reach['kind'];

export interface ReachOutcome {
  readonly ok: boolean;
  readonly ttfbMs?: number;
  readonly edgeReached: boolean;
}

export interface Connectivity {
  /** @complexity time O(1), cached */
  current(): Reach;
  subscribe(fn: (r: Reach) => void): () => void;
  /** Single-flight GET /v1/health with a body check, bounded by cfg.net.probe.timeoutMs. */
  probe(signal: AbortSignalLike): Promise<Reach>;
  /** Passive evidence from real calls. */
  reportOutcome(o: ReachOutcome): void;
}
