/**
 * GENERATED FILE. Do not edit by hand. Source: adapter.json files (device runtime). Regenerate with `pnpm gen`.
 * The ProviderKind registry (Abstract Factory) imported by the composition root.
 */
import { create as createOnDevice } from '../platform/models/on-device/index';
import { create as createRelay } from '../platform/models/relay/index';

export const MODEL_FACTORIES = {
  'on-device': createOnDevice,
  relay: createRelay,
} as const;

export type ManifestProviderKind = keyof typeof MODEL_FACTORIES;
