/**
 * GuardrailPipeline port, v0 typed stub.
 *
 * TODO(guardrails-spec): docs/specs/guardrails-and-grounding.md did not exist when core v0 was cut
 * (M0, 2026-12-06). This encodes only what PLAN A8 and CLAUDE.md make normative: the companion never
 * invents user facts (claims are grounded in the local ledger and checked), never gives medical facts or
 * dosing (wellness only), defends against injection, and validates output. Crisis handling is NOT a
 * guardrail failure: it is the SSE `safety` frame plus the local crisis card. Replace with the spec's
 * stages when it lands (contracts PR).
 */
import type { NoteId } from '@slowglass/contracts';
import type { Result } from '../result';
import type { SafetyError } from '../errors/taxonomy';

export type GuardrailStage =
  'input-injection' | 'grounding' | 'claim-check' | 'medical-scope' | 'output-validate';

/** A claim about the user found in a draft reply, and the ledger evidence for it (if any). */
export interface ClaimCheck {
  readonly span: readonly [start: number, end: number];
  readonly verdict: 'grounded' | 'unsupported' | 'contradicted';
  readonly evidence: readonly NoteId[];
}

export type GuardrailVerdict =
  | { readonly action: 'pass' }
  /** Rewrite unsupported claims as questions, or drop them; text shown so far is never wiped. */
  | { readonly action: 'amend'; readonly stage: GuardrailStage; readonly claims: readonly ClaimCheck[] }
  /** Wellness-only boundary or policy block: answer in character with the authored decline. */
  | { readonly action: 'decline'; readonly stage: GuardrailStage; readonly copyKey: `guardrails.${string}` };

export interface GuardrailInput {
  readonly draft: string;
  /** Ledger facts available to ground claims (bounded working set). */
  readonly groundingNoteIds: readonly NoteId[];
}

export interface GuardrailPipeline {
  /** Pure and synchronous on the device. @complexity time O(draft length + claims·log notes) */
  check(input: GuardrailInput): Result<GuardrailVerdict, SafetyError>;
}
