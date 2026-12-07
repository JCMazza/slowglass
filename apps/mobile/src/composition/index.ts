/**
 * Composition root (O-owned; STANDARDS §10). The only place that knows concrete adapters. The root
 * layout calls `createAppDeps()` once; tests call `createContainer()` with fakes.
 */
export { MODEL_FACTORIES, type ManifestProviderKind } from './adapters.manifest';
export { createAppDeps, createContainer, type PlatformAdapters } from './container';
export { createLogger, createRingBufferSink, RING_CAPACITY, type RingBufferSink } from './ring-logger';
