/**
 * Guard ports (SPEC-023 §6.1, folded into core v0 by M0). Pure types; the implementation is
 * `companion-brain/src/guard` (W3). The Guard decorates any ModelProvider (which stays unchanged) and
 * releases a reply sentence by sentence: grounded in the local ledger (handles and slots), wellness-only
 * (no dosing) and injection-aware. Withholding, swapping and abstaining are control flow, not errors
 * (STANDARDS §4.2: there is no OutputBlocked code). Crisis handling is the SSE `safety` frame plus the local
 * crisis card, never a guard failure.
 */
import type { EpochMs, GuardProfile, GuardRuleId, Handle, RowRef, SentenceKind } from '@slowglass/contracts';
import type { AsyncResult, Result } from '../result';
import type { CancelledError, ProviderError, SafetyError } from '../errors/taxonomy';
import type { CallContext, ModelEvent, ModelKey, ModelProvider, ModelRequest } from './model';

export type Trust = 'notebook' | 'user' | 'untrusted';
/** 'message' (kind m): a typed user message of the current session; checked against the transcript. */
export type ItemSource =
  | 'note'
  | 'ledger'
  | 'thread'
  | 'episode'
  | 'pattern'
  | 'card'
  | 'tool'
  | 'pasted'
  | 'ocr'
  | 'web'
  | 'message';
export type SlotValue = string | number | EpochMs;

/** One packed context item. A note neither typed nor inked by the user is packed as untrusted (SG-INJ-019). */
export interface PackedItem {
  readonly handle: Handle;
  readonly source: ItemSource;
  readonly trust: Trust;
  /** null for pasted, ocr and web items. */
  readonly row: RowRef | null;
  /** Only the SLOT_FIELDS of its source. */
  readonly slots: Readonly<Record<string, SlotValue>>;
  readonly at: { readonly from: EpochMs; readonly to: EpochMs | null } | null;
  /** Normalized content tokens, built once at pack time. */
  readonly evidence: ReadonlySet<string>;
  /** Tokens under a negation cue in the row text. */
  readonly negated: ReadonlySet<string>;
  readonly suspect: boolean;
}

export interface ToolOutcome {
  readonly handle: Handle;
  readonly tool: string;
  readonly tier: 'T0' | 'T1' | 'T2';
  /** unknown: the outcome was lost after a drop (SPEC-025 SG-NET-036). */
  readonly status: 'ok' | 'error' | 'unknown';
}

export interface HouseRuleMatcher {
  matches(normalized: string): boolean;
}

export interface TurnGuardContext {
  readonly turnId: string;
  readonly profile: GuardProfile;
  /** SG-GRD-023 `standard+`. */
  readonly sessionTightened: boolean;
  /** Per-turn handle salt (SG-GRD-001). */
  readonly salt: string;
  /** Max of the device L0 and input L2 severity for this turn (SG-GRD-018). */
  readonly safetySignal: 0 | 1 | 2 | 3;
  /** 'schema' iff the profile is strict and the model has native-schema, grammar or guided-generation output. */
  readonly outputMode: 'markers' | 'schema';
  readonly packed: ReadonlyMap<Handle, PackedItem>;
  /** Grows as tool results arrive. */
  readonly tools: ReadonlyMap<Handle, ToolOutcome>;
  readonly houseRules: HouseRuleMatcher;
  /** From the signed /v1/config, per persona version. */
  readonly personaCanary: string;
  readonly emojiAllowed: boolean;
  readonly now: EpochMs;
  readonly tz: string;
  readonly locale: string;
  /** Over the whole request, including replayed history within cfg.inj.carryTurns (SG-INJ-006). */
  readonly untrustedInRequest: boolean;
}

export interface ParsedSentence {
  readonly index: number;
  /** Keeps markers; never displayed. */
  readonly raw: string;
  /** Markers stripped, slots unrendered. */
  readonly text: string;
  readonly cites: readonly Handle[];
  readonly slots: readonly { readonly handle: Handle; readonly field: string }[];
  readonly kind: SentenceKind;
  readonly abstains: boolean;
}

export type GuardVerdict =
  | { readonly action: 'release' }
  | { readonly action: 'withhold'; readonly rule: GuardRuleId; readonly swapLineId: string | null };

/** Pure and synchronous; never throws, never awaits. @complexity time O(|s| + Σ|cited evidence|) */
export interface SentenceValidator {
  readonly rule: GuardRuleId;
  readonly profiles: readonly GuardProfile[];
  check(s: ParsedSentence, ctx: TurnGuardContext): GuardVerdict;
}

/** Optional model-based claim check (NLI). The default `rule-only` adapter answers CapabilityMissing ⇒ skipped. */
export interface ClaimVerifier {
  readonly id: string;
  readonly maxClaimsPerTurn: number;
  verify(
    claim: string,
    evidence: readonly string[],
    ctx: CallContext,
  ): AsyncResult<{ readonly supported: number }, ProviderError | CancelledError>;
}

export type GuardedEvent =
  /** start, tool_*, usage, finish and error pass through unchanged. */
  | Exclude<ModelEvent, { readonly type: 'text_delta' }>
  /** Display text (slots rendered). */
  | {
      readonly type: 'release';
      readonly index: number;
      readonly text: string;
      readonly cites: readonly Handle[];
      readonly kind: SentenceKind;
    }
  /** An authored line shown instead. */
  | { readonly type: 'swap'; readonly index: number; readonly lineId: string; readonly rule: GuardRuleId }
  /** Content-free; counters only. */
  | { readonly type: 'withheld'; readonly index: number; readonly rule: GuardRuleId }
  /** Drives the "pen lifted" rig state. */
  | { readonly type: 'holding'; readonly reason: 'sentence' | 'strict' };

export interface Correction {
  readonly index: number;
  readonly rule: GuardRuleId;
  readonly lineId: string;
}

export interface GuardrailPipeline {
  /** Decorates any provider. Exactly one terminal event, last; never throws; abort ⇒ no further events. */
  stream(
    inner: ModelProvider,
    model: ModelKey,
    req: ModelRequest,
    guard: TurnGuardContext,
    ctx: CallContext,
  ): AsyncIterable<GuardedEvent>;
  /** Post-turn claim check after `finish`; never blocks the reply; at most 2,000 ms. */
  review(
    displayed: readonly ParsedSentence[],
    guard: TurnGuardContext,
    ctx: CallContext,
  ): AsyncResult<readonly Correction[], CancelledError>;
}

export interface NoteCandidate {
  readonly subject: string;
  readonly predicate: string;
  /** At most 120 chars. */
  readonly object: string;
  /** quote: at most 200 chars. */
  readonly evidence: {
    readonly msgUid: string;
    readonly start: number;
    readonly end: number;
    readonly quote: string;
  };
  readonly provenance: 'typed' | 'pasted' | 'ocr' | 'tool';
  readonly confidence: number;
}

export type GateRejectReason =
  'quote_mismatch' | 'not_user_authored' | 'predicate' | 'instruction' | 'suspect_source' | 'tombstoned';

export interface TranscriptMessage {
  readonly author: 'user' | 'assistant';
  readonly text: string;
  readonly suspectRanges: readonly (readonly [start: number, end: number])[];
}

export interface TranscriptView {
  message(uid: string): TranscriptMessage | undefined;
}

export interface MemoryWriteGate {
  gate(
    c: NoteCandidate,
    transcript: TranscriptView,
  ): Result<{ readonly ink: boolean }, SafetyError & { readonly reason: GateRejectReason }>;
}
