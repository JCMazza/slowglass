/**
 * Route escalation (SPEC-004 SG-MODEL-038..041; 06 §4.5 "sticky and escalate-only per session"). Pure.
 * A chat turn is served on `chat.sensitive` once any escalation cause is present; nothing in a session
 * ever moves it back down. The relay alone decides: a device naming `chat.sensitive` without relay
 * evidence is served as `chat.everyday` (06 §5.3 crisis rule 1).
 * @complexity time O(1) space O(1)
 */
import type { RouteName } from '@slowglass/contracts';

/**
 * Why a turn is escalated: relay L0 or L2 on the user's letter, a refusal, an output-check crisis hit, a
 * continuation or lease that was signed escalated, or the session already escalated in this isolate.
 */
export type EscalationCause = 'l0' | 'l2' | 'refusal' | 'output' | 'signed' | 'session' | 'install';

export interface Escalation {
  readonly sensitive: boolean;
  /** The first cause seen (content-free; for tests and future logging). */
  readonly cause: EscalationCause | null;
}

export const NOT_ESCALATED: Escalation = { sensitive: false, cause: null };

/** Escalate-only: once sensitive, always sensitive. */
export function escalate(prev: Escalation, cause: EscalationCause | null): Escalation {
  if (prev.sensitive || cause === null) return prev;
  return { sensitive: true, cause };
}

/** Whether escalation applies to a route: every `chat.*` route except the sensitive one itself. */
export const isChatRoute = (route: RouteName): boolean => route.startsWith('chat.');

/** The route a turn is served on. */
export function servedRoute(requested: RouteName, e: Escalation): RouteName {
  if (e.sensitive && isChatRoute(requested)) return 'chat.sensitive';
  if (requested === 'chat.sensitive') return 'chat.everyday';
  return requested;
}
