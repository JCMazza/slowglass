/**
 * What the relay composition root hands every model adapter factory. Adapters never read env or globals.
 */
import type { ProviderModel } from '@slowglass/core';

export interface AdapterDeps {
  /** Injected so tests replay recorded upstream bytes with no network. */
  readonly fetch: typeof fetch;
  /** The relay allowlist entries this adapter serves (relay/config/models.ts, filtered by provider). */
  readonly models: readonly ProviderModel[];
  readonly nowMs: () => number;
}
