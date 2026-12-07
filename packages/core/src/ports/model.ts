/**
 * The model port (06 §4.2; O-owned, frozen after M0). Feature code talks to ModelProvider only; adding a
 * model is one adapter folder + adapter.json + config. Errors use the one taxonomy; retry, fallback and
 * breaker flags come from PROVIDER_POLICY, never from the error.
 *
 * Invariants (asserted by the conformance kit in @slowglass/core/testing):
 * 1. Exactly one terminal event ('finish' | 'error'), and it comes last.
 * 2. tool_call_* events for an id are ordered start, deltas, end.
 * 3. 'usage' comes before 'finish'.
 * 4. No events after abort.
 * 5. stream() never rejects.
 * 8. Forced tool choice on a provider whose caps lack it yields a deterministic mapping, never a 400.
 */
import type {
  Capabilities,
  Continuation,
  Effort,
  FinishReason,
  Message,
  ModelKey,
  OperatorNote,
  Part,
  ProviderKind,
  ReasoningPart,
  RouteId,
  ToolChoice,
  UsdMicros,
} from '@slowglass/contracts';
import type { ConsentToken } from '@slowglass/contracts/privacy';
import type { Result } from '../result';
import type {
  CancelledError,
  ConsentError,
  DomainError,
  ProviderError,
  ValidationError,
} from '../errors/taxonomy';
import type { Clock } from './clock';
import type { Logger } from './logger';
import type { AbortSignalLike } from './abort';

export type {
  Capabilities,
  Effort,
  FinishReason,
  Message,
  ModelKey,
  OperatorNote,
  Part,
  ProviderKind,
  RouteId,
};

export type JsonSchema = Readonly<Record<string, unknown>>;
/**
 * The soft landing (SPEC-006 SG-LIMIT-007): the relay answered with `domain/AllowanceDeferred` instead of a
 * reply because the install's allowance is spent. Not a provider failure: never retried, no fallback, no
 * breaker; `retryAt` (device clock) is when Hollis can write again. Copy: LIM-01 / LIM-03.
 */
export type AllowanceDeferredError = DomainError<'AllowanceDeferred'>;
export type ModelStreamError = ProviderError | ConsentError | CancelledError | AllowanceDeferredError;

export interface SystemSegment {
  readonly id: string;
  readonly text: string;
  readonly stability: 'frozen' | 'session' | 'turn';
}

export interface ToolSpec {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly strict: boolean;
}

export type Sensitivity = 'none' | 'user-content' | 'health' | 'crisis';

export interface ModelRequest {
  /** Persona segments are added by the relay, never sent by the device. */
  readonly system: readonly SystemSegment[];
  /** Append-only, canonical serialization (cache stability). */
  readonly messages: readonly Message[];
  /** Sorted by name. */
  readonly tools?: readonly ToolSpec[];
  readonly operatorNotes?: readonly OperatorNote[];
  /** Honoured only where caps allow; otherwise mapped deterministically (never a 400). */
  readonly toolChoice?: ToolChoice;
  /** Honoured only where caps.sampling. */
  readonly sampling?: { readonly temperature?: number; readonly topP?: number };
  readonly output?:
    { readonly type: 'text' } | { readonly type: 'json'; readonly name: string; readonly schema: JsonSchema };
  readonly maxOutputTokens: number;
  readonly effort?: Effort;
  readonly cache?: { readonly ttl: '5m' | '1h' };
  /** Accepted by the relay only with a relay-issued contSig. */
  readonly continuation?: Continuation;
  /** `sensitivity` is a routing hint on the device; the relay never grants an exemption from it. */
  readonly meta: {
    readonly route: RouteId;
    readonly sensitivity: Sensitivity;
    readonly turnId: string;
    readonly background: boolean;
  };
}

export type ModelEvent =
  | { readonly type: 'start'; readonly modelKey: ModelKey; readonly providerModelId: string }
  | { readonly type: 'text_delta'; readonly text: string }
  | { readonly type: 'tool_call_start'; readonly id: string; readonly name: string }
  | { readonly type: 'tool_call_delta'; readonly id: string; readonly argsFragment: string }
  | { readonly type: 'tool_call_end'; readonly id: string; readonly args: unknown }
  | { readonly type: 'reasoning_block'; readonly part: ReasoningPart }
  | {
      readonly type: 'usage';
      readonly input: number;
      readonly output: number;
      readonly cacheRead: number;
      readonly cacheWrite: number;
      readonly costMicros: UsdMicros;
    }
  | {
      readonly type: 'finish';
      readonly reason: FinishReason;
      readonly refusal?: { readonly category: string | null };
      readonly servedBy: { readonly modelKey: ModelKey; readonly serverFallback: boolean };
    }
  | { readonly type: 'error'; readonly error: ModelStreamError; readonly afterFirstToken: boolean };
export type ModelEventType = ModelEvent['type'];

/** ConsentToken is minted only by packages/privacy; one token per recipient key. */
export interface CallContext {
  readonly signal: AbortSignalLike;
  readonly deadlineMs: number;
  readonly clock: Clock;
  readonly log: Logger;
  readonly consent: readonly ConsentToken[];
}

export interface ModelProvider {
  readonly kind: ProviderKind;
  /** @complexity time O(1) */
  capabilities(model: ModelKey): Capabilities | undefined;
  /** Never throws or rejects. Exactly one terminal event ('finish' | 'error'), and it is last. */
  stream(model: ModelKey, req: ModelRequest, ctx: CallContext): AsyncIterable<ModelEvent>;
  /** On-device: one tiny real call, cached per app session. */
  probe?(model: ModelKey, ctx: CallContext): Promise<Result<undefined, ModelStreamError>>;
}

/** Relay-side model allowlist entry (relay/config/models.ts). */
export interface ProviderModel {
  readonly modelKey: ModelKey;
  readonly provider: ProviderKind;
  readonly providerModelId: string;
  readonly caps: Capabilities;
  readonly enabled: boolean;
}

/** Relay adapters split into two pure halves, unit-tested with recorded fixtures and no network. */
export interface WireAdapter<Up, State> {
  /** All per-provider formatting lives here. */
  encode(req: ModelRequest, persona: readonly SystemSegment[], model: ProviderModel): Up;
  initDecode(): State;
  /** Incremental. @complexity time O(bytes) space O(1) carry */
  decode(chunk: Uint8Array, state: State): readonly ModelEvent[];
}

/** Every adapter folder's index.ts exports a factory of this shape (STANDARDS §1.2). */
export type ModelProviderFactory<Deps> = (cfg: unknown, deps: Deps) => Result<ModelProvider, ValidationError>;
