/**
 * Onboarding state machine (SPEC-030 §6.2, SG-ONBOARD-001). Door → age → "Hollis is an AI" → thinking-service
 * consent → naming → Sitting → done. Under-18 goes to `closed`, which only a fresh adult OS signal leaves
 * (SG-ONBOARD-008). No health or Life Chapter step: every chapter is off by default (A12, SPEC-027).
 * `transition` is exhaustive over this table and returns null for an undeclared edge. @complexity time O(1)
 */
export const STEPS = [
  'door',
  'age',
  'closed',
  'disclosure',
  'thinking',
  'naming',
  'sitting',
  'done',
] as const;
export type Step = (typeof STEPS)[number];

export type FlowEvent =
  | { readonly type: 'ENTER' }
  | { readonly type: 'AGE_ADULT' }
  | { readonly type: 'AGE_MINOR' }
  | { readonly type: 'RECHECK_ADULT' }
  | { readonly type: 'ACK' }
  | { readonly type: 'DECIDED' }
  | { readonly type: 'NAMED' }
  | { readonly type: 'FINISH' };

const EDGES: Readonly<Record<Step, Partial<Record<FlowEvent['type'], Step>>>> = {
  door: { ENTER: 'age' },
  age: { AGE_ADULT: 'disclosure', AGE_MINOR: 'closed' },
  closed: { RECHECK_ADULT: 'disclosure' },
  disclosure: { ACK: 'thinking' },
  thinking: { DECIDED: 'naming' },
  naming: { NAMED: 'sitting' },
  sitting: { FINISH: 'done' },
  done: {},
};

export function transition(step: Step, event: FlowEvent): Step | null {
  return EDGES[step][event.type] ?? null;
}

export function isStep(v: unknown): v is Step {
  return STEPS.some((s) => s === v);
}
