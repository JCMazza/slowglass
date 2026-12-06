/**
 * Relay Worker entry (O-owned; STANDARDS §5): handler(req, env, deps) with one top-level try/catch that maps
 * errors to {kind, code} and never logs `.message`. The Worker itself lands in the relay stage of M0.
 */
export { MODEL_FACTORIES, type ManifestProviderKind } from './core/adapters.manifest';
