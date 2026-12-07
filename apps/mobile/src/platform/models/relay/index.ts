/**
 * `relay` model adapter (device; owner W3). Makes the whole relay look like one provider: POSTs
 * RelayTurnRequest to /v1/turn and decodes the SSE union (provider.ts). The factory parses `cfg` with the
 * adapter's own zod schema; the composition root injects `expo/fetch`, the chat session and the frame
 * observer (wiring is O-owned: proposed in the W3-S1 PR).
 */
import { ok, parseAt, type ModelProviderFactory } from '@slowglass/core';
import { RelayConfig, type RelayDeps } from './config';
import { createRelayProvider } from './provider';

export {
  RelayConfig,
  type FetchInit,
  type FetchLike,
  type FetchResponseLike,
  type RelayDeps,
  type RelaySession,
} from './config';
export { createRelayProvider } from './provider';
export { RELAY_PROVIDER_ID } from './frames';

export const create: ModelProviderFactory<RelayDeps> = (cfg, deps) => {
  const r = parseAt(RelayConfig, cfg, 'env');
  return r.ok ? ok(createRelayProvider(r.value, deps)) : r;
};
