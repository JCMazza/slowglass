/**
 * FixtureProvider: deterministic recorded streams (LLM_MODE=fixture). Production builds and the
 * production Worker refuse to start with it enabled. It validates requests the way every real adapter
 * must (InvalidRequest for non user/assistant roles or an unsigned continuation) and maps forced tool
 * choice deterministically, so it doubles as the reference implementation for the conformance kit.
 */
import { Continuation, Message, ModelKey, ProviderKind, ProviderId, UsdMicros } from '@slowglass/contracts';
import type { Capabilities } from '@slowglass/contracts';
import type { CallContext, ModelEvent, ModelProvider, ModelRequest } from '../ports/model';
import type { ProviderError } from '../errors/taxonomy';

export const FIXTURE_MODEL_KEY = ModelKey.parse('fixture');
const KIND = ProviderKind.parse('fixture');
const PROVIDER_ID = ProviderId.parse('fixture');

export const FIXTURE_CAPS: Capabilities = {
  locality: 'relay',
  recipient: null,
  contextTokens: 32_000,
  maxOutputTokens: 4096,
  streaming: true,
  input: { image: false, pdf: false, audio: false },
  tools: { parallel: false, strictSchemas: true, serverTools: [], maxTools: 16, forcedChoice: false },
  structuredOutput: 'prompt-only',
  reasoning: { kind: 'none', levels: [], opaqueReplay: false },
  sampling: false,
  caching: { kind: 'none', minPrefixTokens: 0, ttls: [] },
  midConversationSystem: false,
  prefill: false,
  refusalSignal: 'finish_reason',
  serverSideFallback: false,
  foregroundOnly: false,
  backgroundEligible: true,
  tokenizer: { exact: false, charsPerToken: 4 },
};

/** A recorded transcript: the events the provider replays for a matching request. */
export interface FixtureTranscript {
  readonly name: string;
  /** Selected when the last user text includes this marker; the first transcript is the default. */
  readonly marker: string;
  readonly events: readonly ModelEvent[];
}

export function textTranscript(name: string, marker: string, chunks: readonly string[]): FixtureTranscript {
  return {
    name,
    marker,
    events: [
      { type: 'start', modelKey: FIXTURE_MODEL_KEY, providerModelId: 'fixture-v0' },
      ...chunks.map((text): ModelEvent => ({ type: 'text_delta', text })),
      {
        type: 'usage',
        input: 12,
        output: chunks.length,
        cacheRead: 0,
        cacheWrite: 0,
        costMicros: UsdMicros.parse(0),
      },
      { type: 'finish', reason: 'stop', servedBy: { modelKey: FIXTURE_MODEL_KEY, serverFallback: false } },
    ],
  };
}

const invalid = (afterFirstToken: boolean): ModelEvent => ({
  type: 'error',
  afterFirstToken,
  error: {
    kind: 'provider',
    code: 'InvalidRequest',
    providerId: PROVIDER_ID,
    modelKey: FIXTURE_MODEL_KEY,
    afterFirstToken,
  } satisfies ProviderError,
});

const lastUserText = (req: ModelRequest): string => {
  const last = req.messages.findLast((m) => m.role === 'user');
  const part = last?.parts.find((p) => p.type === 'text');
  return part?.type === 'text' ? part.text : '';
};

/** True if the request is one every adapter must refuse with InvalidRequest. */
export function isInvalidModelRequest(req: ModelRequest): boolean {
  if (!req.messages.every((m) => Message.safeParse(m).success)) return true;
  return req.continuation !== undefined && !Continuation.safeParse(req.continuation).success;
}

/**
 * Deterministic tool-choice mapping for providers without forced choice (06 §4.3): 'required' and
 * {name} become 'auto' plus a one-line instruction. Never a 400.
 */
export function mapToolChoice(
  choice: ModelRequest['toolChoice'],
  caps: Capabilities,
): {
  readonly toolChoice: 'auto' | 'none' | 'required' | { readonly name: string };
  readonly instruction: string | null;
} {
  if (choice === undefined) return { toolChoice: 'auto', instruction: null };
  const forced = caps.tools !== false && caps.tools.forcedChoice;
  if (forced || choice === 'auto' || choice === 'none') return { toolChoice: choice, instruction: null };
  const instruction =
    choice === 'required' ? 'Call exactly one of the provided tools.' : `Call the tool named ${choice.name}.`;
  return { toolChoice: 'auto', instruction };
}

export function createFixtureProvider(transcripts: readonly FixtureTranscript[]): ModelProvider {
  return {
    kind: KIND,
    capabilities: (model) => (model === FIXTURE_MODEL_KEY ? FIXTURE_CAPS : undefined),
    stream(model: ModelKey, req: ModelRequest, ctx: CallContext): AsyncIterable<ModelEvent> {
      return {
        async *[Symbol.asyncIterator]() {
          await Promise.resolve();
          if (model !== FIXTURE_MODEL_KEY || isInvalidModelRequest(req)) {
            yield invalid(false);
            return;
          }
          const text = lastUserText(req);
          const chosen = transcripts.find((t) => text.includes(t.marker)) ?? transcripts[0];
          if (chosen === undefined) {
            yield invalid(false);
            return;
          }
          let afterFirstToken = false;
          for (const ev of chosen.events) {
            if (ctx.signal.aborted) {
              yield { type: 'error', afterFirstToken, error: { kind: 'cancelled', reason: 'user' } };
              return;
            }
            if (ev.type === 'text_delta') afterFirstToken = true;
            yield ev;
          }
        },
      };
    },
  };
}
