/** Public API of `shared/lib` (cross-feature helpers; imports no feature). Owner: W4 (seeded by M0). */
export {
  DepsProvider,
  useDeps,
  type AppDeps,
  type ChatModel,
  type RelayFrameListener,
  type RelayLink,
} from './deps';
export { noAgeSignal, type AgeSignal, type AgeSignalResult } from './age-signal';
export { useDbStatus, type DbState } from './use-db-status';
export { useSql, type SqlState } from './use-sql';
export { createIdGen, newSupportRef } from './ids';
export { fromHex, toHex } from './hex';
export { ms, percentile, type DevSpikes, type SpikeReport, type SseSpikeOptions } from './dev-spikes';
export { runVectorSpike } from './vector-spike';
