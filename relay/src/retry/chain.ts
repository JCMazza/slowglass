/**
 * Relay-side chain resolution (owner W3; M0 subset of 06 §4.5 resolveChain). Pure. Filters the route's
 * effective chain by: relay locality, an enabled allowlist entry, a registered adapter, and consent
 * (a fallback never reaches a recipient the user has not consented to). Breakers, eval lock, the Same
 * Friend pin and capability `needs` land with W3.
 */
import {
  effectiveChain,
  type ChainMode,
  type ModelKey,
  type ProviderKind,
  type RecipientId,
  type RouteName,
} from '@slowglass/contracts';
import type { ModelProvider, ProviderModel } from '@slowglass/core';

export interface ChainLink {
  readonly model: ProviderModel;
  readonly provider: ModelProvider;
}

export interface ChainInputs {
  readonly mode: ChainMode;
  readonly models: readonly ProviderModel[];
  readonly providers: ReadonlyMap<ProviderKind, ModelProvider>;
  readonly recipients: readonly RecipientId[];
}

/**
 * The relay picks chat.sensitive on its own evidence (06 §5.3 crisis rule 1); a device asking for it
 * without evidence is served as chat.everyday.
 * @complexity time O(1)
 */
export function servedRoute(requested: RouteName, crisisEvidence: boolean): RouteName {
  if (crisisEvidence && requested.startsWith('chat.')) return 'chat.sensitive';
  if (requested === 'chat.sensitive' && !crisisEvidence) return 'chat.everyday';
  return requested;
}

/** @complexity time O(k·m) for k ≤ 5 chain entries and m allowlist entries */
export function resolveRelayChain(route: RouteName, x: ChainInputs): readonly ChainLink[] {
  const byKey = new Map<ModelKey, ProviderModel>(x.models.map((m) => [m.modelKey, m]));
  return effectiveChain(route, x.mode).flatMap((entry): ChainLink[] => {
    if (entry.locality !== 'relay') return [];
    const model = byKey.get(entry.modelKey);
    const provider = model === undefined ? undefined : x.providers.get(model.provider);
    if (model === undefined || provider === undefined || !model.enabled) return [];
    const r = model.caps.recipient;
    if (r !== null && !x.recipients.some((id) => id === r.id)) return [];
    return [{ model, provider }];
  });
}
