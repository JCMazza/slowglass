/**
 * Composition root (O-owned; STANDARDS §10). The only place that knows concrete adapters. It imports the
 * generated adapters.manifest.ts; the container is wired in the Expo stage of M0.
 */
export { MODEL_FACTORIES, type ManifestProviderKind } from './adapters.manifest';
