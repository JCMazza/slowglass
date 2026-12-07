/**
 * `fixture` model adapter (relay). Deterministic recorded streams (LLM_MODE=fixture). The production
 * Worker refuses to start in fixture mode (relay/src/core/env.ts). Owner W3; built in M0.
 */
import * as z from 'zod';
import { ProviderKind, type Capabilities, type ModelKey } from '@slowglass/contracts';
import {
  ok,
  parseAt,
  type CallContext,
  type ModelEvent,
  type ModelProvider,
  type ModelProviderFactory,
  type ModelRequest,
} from '@slowglass/core';
import { cancelledEvent, isInvalidModelRequest, lastUserText, providerError } from '../_shared/index';
import {
  FIXTURE_ALT_MODEL_KEY,
  FIXTURE_MODEL_KEY,
  FIXTURE_PROVIDER_ID,
  FIXTURE_TRANSCRIPTS,
  type FixtureTranscript,
} from './transcripts';

export {
  FIXTURE_ALT_MODEL_KEY,
  FIXTURE_MODEL_KEY,
  FIXTURE_TRANSCRIPTS,
  type FixtureTranscript,
} from './transcripts';

const KIND = ProviderKind.parse('fixture');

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

const FixtureConfig = z.strictObject({}).optional();

const isFixtureModel = (m: ModelKey): boolean => m === FIXTURE_MODEL_KEY || m === FIXTURE_ALT_MODEL_KEY;

/**
 * Classifier transcripts answer only the internal `safety.classify` route; chat transcripts the rest. A
 * transcript pinned to one fixture model (`model`) is served only by that model, so a marker can fail on
 * the primary and succeed on the fallback.
 */
function pick(
  transcripts: readonly FixtureTranscript[],
  x: { readonly req: ModelRequest; readonly model: ModelKey },
): FixtureTranscript | undefined {
  const text = lastUserText(x.req.messages);
  const wanted = x.req.meta.route === 'safety.classify' ? 'classifier' : undefined;
  const role = x.model === FIXTURE_ALT_MODEL_KEY ? 'alt' : 'primary';
  const pool = transcripts.filter((t) => t.kind === wanted && (t.model ?? role) === role);
  return pool.find((t) => t.marker !== '' && text.includes(t.marker)) ?? pool[0];
}

interface ReplayArgs {
  readonly transcripts: readonly FixtureTranscript[];
  readonly model: ModelKey;
  readonly req: ModelRequest;
}

async function* replay(a: ReplayArgs, ctx: CallContext): AsyncGenerator<ModelEvent> {
  await Promise.resolve();
  const scope = { providerId: FIXTURE_PROVIDER_ID, modelKey: a.model };
  const chosen = pick(a.transcripts, a);
  if (!isFixtureModel(a.model) || isInvalidModelRequest(a.req) || chosen === undefined) {
    yield providerError(scope, 'InvalidRequest', { afterFirstToken: false });
    return;
  }
  let afterFirstToken = false;
  for (const ev of chosen.events) {
    if (ctx.signal.aborted) {
      yield cancelledEvent(afterFirstToken);
      return;
    }
    if (ev.type === 'text_delta') afterFirstToken = true;
    yield ev;
  }
}

/** Builds the provider from an explicit transcript list (tests) or the built-in set. */
export function createFixtureProvider(
  transcripts: readonly FixtureTranscript[] = FIXTURE_TRANSCRIPTS,
): ModelProvider {
  return {
    kind: KIND,
    capabilities: (model) => (isFixtureModel(model) ? FIXTURE_CAPS : undefined),
    stream: (model, req, ctx) => replay({ transcripts, model, req }, ctx),
  };
}

export const create: ModelProviderFactory<unknown> = (cfg) => {
  const r = parseAt(FixtureConfig, cfg, 'env');
  return r.ok ? ok(createFixtureProvider()) : r;
};
