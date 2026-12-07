/**
 * relay/src/safety (owner W3): relay L0 crisis evidence (whole message), the L2 classifier subrequest and
 * the gate that merges its verdict into the stream. The output-side check lands with W3-S2.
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
