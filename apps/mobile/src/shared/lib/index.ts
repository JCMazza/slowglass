/** Public API of `shared/lib` (cross-feature helpers; imports no feature). Owner: W4 (seeded by M0). */
export { DepsProvider, useDeps, type AppDeps, type RelayFrameListener, type RelayLink } from './deps';
export { useDbStatus, type DbState } from './use-db-status';
export { fromHex, toHex } from './hex';
export { ms, percentile, type DevSpikes, type SpikeReport, type SseSpikeOptions } from './dev-spikes';
export { runVectorSpike } from './vector-spike';
