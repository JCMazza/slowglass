/**
 * Relay chain table (O-owned config; W3-S2 by delegation): the ordered model entries a route is served on,
 * per `LLM_MODE` (06 §4.5; SPEC-004 SG-MODEL-042..044). The router (relay/src/retry/chain.ts) filters these
 * by the allowlist (`enabled`), registered adapters and consent, and the executor skips open breakers.
 *
 * - `prod`: the contracts route table. `chat.everyday` leads with Haiku and `chat.sensitive` with Sonnet;
 *   both Claude entries stay `enabled: false` in models.ts until the founder says "ready" (zero spend).
 * - `dev`: every non-internal route runs on the local Ollama model, then the fixture provider (founder
 *   override, M0 brief); internal routes (the L2 classifier) on the fixture provider.
 * - `fixture`: two fixture models so fallback and continuation run with no network. The sensitive route
 *   leads with the other entry, as in prod, so an escalated turn is visibly served by a different model.
 */
import {
  effectiveChain,
  MODEL_KEYS,
  ModelKey,
  ROUTES,
  type ChainEntry,
  type ChainMode,
  type RouteName,
  type RouteSpec,
} from '@slowglass/contracts';

export const FIXTURE_ALT = ModelKey.parse('fixture-alt');

const relay = (modelKey: ModelKey): ChainEntry => ({ locality: 'relay', modelKey });
const FIXTURE_CHAT: readonly ChainEntry[] = [relay(MODEL_KEYS.fixture), relay(FIXTURE_ALT)];
const FIXTURE_SENSITIVE: readonly ChainEntry[] = [relay(FIXTURE_ALT), relay(MODEL_KEYS.fixture)];
const FIXTURE_INTERNAL: readonly ChainEntry[] = [relay(MODEL_KEYS.fixture)];

/** The configured chain of a route in a mode, before the allowlist and breaker filters. @complexity O(1) */
export function relayChain(route: RouteName, mode: ChainMode): readonly ChainEntry[] {
  if (mode !== 'fixture') return effectiveChain(route, mode);
  const spec: RouteSpec = ROUTES[route];
  if (spec.internal === true) return FIXTURE_INTERNAL;
  return route === 'chat.sensitive' ? FIXTURE_SENSITIVE : FIXTURE_CHAT;
}
