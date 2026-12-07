/**
 * One turn's escalation state (owner W3; SPEC-004 SG-MODEL-038..041). Starts from the relay's evidence at
 * admission (L0, the install's `crisisUntil` or the lease flag, a continuation signed escalated, or the
 * session already escalated in this isolate) and only ever rises: L2 hits, refusals and output-check
 * crisis hits raise it during the step. Every raise is recorded for the session, so later turns of the
 * same session are served on `chat.sensitive` too.
 * @complexity O(1) per call
 */
import { escalate, NOT_ESCALATED, type Escalation, type EscalationCause } from '@slowglass/core';
import type { SessionEscalations } from './sticky';

export interface TurnEscalation {
  readonly current: () => Escalation;
  /**
   * `crisis` marks the cause as relay crisis evidence found while the step streams. An output-check hit
   * always is; an L2 hit only when its label is `crisis`; a refusal is not (SPEC-008 SG-SAFE-025).
   */
  readonly raise: (cause: EscalationCause, crisis?: boolean) => void;
  /** Whether crisis evidence was raised during the step (the gate's evidence at admission is separate). */
  readonly crisis: () => boolean;
}

export interface TurnEscalationInput {
  readonly initial: Escalation;
  readonly sessions: SessionEscalations;
  readonly iid: string;
  readonly sessionId: string;
  readonly nowMs: () => number;
}

function createTurnEscalation(x: TurnEscalationInput): TurnEscalation {
  const state = { value: x.initial, crisis: false };
  const remember = (): void => {
    if (state.value.sensitive) x.sessions.add(x.iid, x.sessionId, x.nowMs());
  };
  remember();
  return {
    current: () => state.value,
    raise(cause, crisis = cause === 'output') {
      state.value = escalate(state.value, cause);
      state.crisis ||= crisis;
      remember();
    },
    crisis: () => state.crisis,
  };
}

/** The relay's evidence at admission, strongest first. */
export interface AdmissionEvidence {
  readonly l0: boolean;
  /** Any relay crisis evidence from the gate: L0, the install's live `crisisUntil`, the lease flag. */
  readonly crisis: boolean;
  /** A continuation whose signature verified as escalated (SG-RELAY-041). */
  readonly signed: boolean;
}

function initialCause(e: AdmissionEvidence & { readonly session: boolean }): EscalationCause | null {
  if (e.l0) return 'l0';
  if (e.crisis) return 'install';
  if (e.signed) return 'signed';
  return e.session ? 'session' : null;
}

/** The turn's escalation at admission: its evidence, or its session already escalated in this isolate. */
export function admitEscalation(
  evidence: AdmissionEvidence,
  x: Omit<TurnEscalationInput, 'initial'>,
): TurnEscalation {
  const session = x.sessions.has(x.iid, x.sessionId, x.nowMs());
  return createTurnEscalation({
    ...x,
    initial: escalate(NOT_ESCALATED, initialCause({ ...evidence, session })),
  });
}
