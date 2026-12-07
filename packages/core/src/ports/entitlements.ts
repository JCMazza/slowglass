/**
 * Entitlements port (W5, RevenueCat). Configured only when the paywall opens; S0 shows a static price plate.
 * Memory is never paywalled; crisis support never depends on the paywall.
 */
import type { EpochMs } from '@slowglass/contracts';
import type { AsyncResult } from '../result';
import type { NetworkError, PlatformError } from '../errors/taxonomy';

export type Tier = 'member' | 'free' | 'preview' | 'probation';

export interface EntitlementState {
  readonly tier: Tier;
  readonly expiresAt: EpochMs | null;
  readonly willRenew: boolean;
}

export interface Entitlements {
  current(): AsyncResult<EntitlementState, NetworkError | PlatformError>;
  restore(): AsyncResult<EntitlementState, NetworkError | PlatformError>;
}
