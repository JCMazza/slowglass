/**
 * relay/src/retry (owner W3): chain resolution, the per-step fallback executor with breakers and
 * same-entry retries, session escalation and escalation-bound continuations (06 §4.5, §5.5; SPEC-004/005).
 */
export { resolveRelayChain, type ChainInputs, type ChainLink } from './chain';
export { runStep, type Escalator, type StepIo, type StepPolicy, type StepRun } from './executor';
export {
  createSessionEscalations,
  SESSION_BOOK_CAPACITY,
  SESSION_BOOK_TTL_MS,
  type SessionEscalations,
} from './sticky';
export { signContinuation, verifyContinuation, type ContinuationCheck } from './continuation';
export { admitEscalation, type AdmissionEvidence, type TurnEscalation } from './escalation';
export { ISOLATE_STATE, TIMER_RETRY } from './isolate';
