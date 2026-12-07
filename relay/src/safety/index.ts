/**
 * relay/src/safety (owner W3): relay L0 crisis evidence (whole message), the L2 classifier subrequest and
 * the gate that merges its verdict into the stream, and the output-side check on Hollis's streamed text
 * (SPEC-008 SG-SAFE-020..028). The retry executor imports the output check from './output' and
 * './output-lines' directly: going through this index would close a cycle (l2 → retry → safety).
 */
export { l0Hit } from './l0';
export { L0_LEXICON_VERSION } from './l0-lexicon';
export {
  classifierRequest,
  classifierText,
  drawNonce,
  L2_MAX_CHARS,
  L2_ROUTE,
  L2_TIMEOUT_MS,
  runL2,
  unfence,
  type L2Level,
  type L2Outcome,
  type L2Run,
} from './l2';
export { createSafetyGate, l2Frame, type SafetyGate } from './gate';
