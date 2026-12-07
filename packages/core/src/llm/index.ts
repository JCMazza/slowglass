/**
 * packages/core/src/llm (owner W3; 06 §11.1 "router, executor, breaker, backoff"): the pure pieces of
 * SPEC-004 shared by the relay executor and, later, the device router.
 */
export {
  BREAKER_LIMITS,
  BreakerBook,
  nextAdmitted,
  SlidingBreaker,
  type BreakerLimits,
  type BreakerState,
} from './breaker';
export { RETRY_LIMITS, retryDelayMs, type RetryInput, type RetryLimits } from './backoff';
export {
  escalate,
  isChatRoute,
  NOT_ESCALATED,
  servedRoute,
  type Escalation,
  type EscalationCause,
} from './escalation';
