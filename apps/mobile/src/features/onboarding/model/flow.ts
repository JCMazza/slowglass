/**
 * Onboarding state machine (SPEC-030 §6.2, SG-ONBOARD-001; SPEC-031). Door → age → "Hollis is an AI" →
 * thinking-service consent → naming → reading → reading card → Meet Hollis → done. Under-18 goes to `closed`, which only a fresh adult OS signal leaves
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
  'reading',
  'card',
  'meet',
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
  | { readonly type: 'READ' }
  | { readonly type: 'MEET' }
  | { readonly type: 'FINISH' };

const EDGES: Readonly<Record<Step, Partial<Record<FlowEvent['type'], Step>>>> = {
  door: { ENTER: 'age' },
  age: { AGE_ADULT: 'disclosure', AGE_MINOR: 'closed' },
  closed: { RECHECK_ADULT: 'disclosure' },
  disclosure: { ACK: 'thinking' },
  thinking: { DECIDED: 'naming' },
  naming: { NAMED: 'reading' },
  reading: { READ: 'card' },
  card: { MEET: 'meet' },
  meet: { FINISH: 'done' },
  done: {},
};

export function transition(step: Step, event: FlowEvent): Step | null {
  return EDGES[step][event.type] ?? null;
}

export function isStep(v: unknown): v is Step {
  return STEPS.some((s) => s === v);
}

/** Steps saved by older builds, mapped to where they now resume ('sitting' became the reading). O(1) */
const LEGACY: Readonly<Record<string, Step>> = { sitting: 'reading' };

/** A saved step value as a current Step; unknown values start at the Door. O(n) over STEPS */
export function savedStep(v: unknown): Step {
  if (isStep(v)) return v;
  return (typeof v === 'string' ? LEGACY[v] : undefined) ?? 'door';
}

const NEEDS_ANSWERS: ReadonlySet<Step> = new Set<Step>(['card', 'meet']);

/** The card and Meet need a complete reading; without one, resume at the reading (SPEC-031). O(1) */
export function withReading(step: Step, complete: boolean): Step {
  return NEEDS_ANSWERS.has(step) && !complete ? 'reading' : step;
}

const BEFORE_GATE: ReadonlySet<Step> = new Set<Step>(['door', 'age']);

/**
 * The step to open on, given the saved step and the saved age gate (SG-ONBOARD-010). The two are written one
 * after the other, so a write that failed in between, or a restore, can leave them disagreeing; the gate wins:
 * - a blocked gate always opens the closed screen (the date of birth is never asked a second time);
 * - no gate record means nothing past the age question is reachable;
 * - an adult gate never shows the age question or the closed screen again.
 * @complexity time O(1)
 */
export function resumeStep(saved: Step, gate: 'adult' | 'blocked' | null): Step {
  if (gate === 'blocked') return 'closed';
  if (gate === null) return BEFORE_GATE.has(saved) ? saved : 'age';
  return saved === 'age' || saved === 'closed' ? 'disclosure' : saved;
}
