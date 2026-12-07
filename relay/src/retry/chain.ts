/**
 * Relay-side chain resolution (owner W3; 06 §4.5 resolveChain; SPEC-004 SG-MODEL-042..044). Pure. Filters
 * the route's configured chain (relay/config/chains.ts) by: relay locality, an enabled allowlist entry, a
 * registered adapter, and consent (a fallback never reaches a recipient the user has not consented to,
 * SPEC-004/P3). Breakers are applied by the executor at call time (they need the clock and claim a
 * half-open probe). The eval lock, the Same Friend pin and capability `needs` are not built yet.
 */
import { relayChain } from '../../config/chains';
import {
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

/** @complexity time O(k + m) for k ≤ 5 chain entries and m allowlist entries (one Map build) */
export function resolveRelayChain(route: RouteName, x: ChainInputs): readonly ChainLink[] {
  const byKey = new Map<ModelKey, ProviderModel>(x.models.map((m) => [m.modelKey, m]));
  return relayChain(route, x.mode).flatMap((entry): ChainLink[] => {
    if (entry.locality !== 'relay') return [];
    const model = byKey.get(entry.modelKey);
    const provider = model === undefined ? undefined : x.providers.get(model.provider);
    if (model === undefined || provider === undefined || !model.enabled) return [];
    const r = model.caps.recipient;
    if (r !== null && !x.recipients.some((id) => id === r.id)) return [];
    return [{ model, provider }];
  });
}
