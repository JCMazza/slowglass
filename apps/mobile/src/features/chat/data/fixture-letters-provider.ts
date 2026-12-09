/**
 * Dev-build stand-in for the chat model (SPEC-030 §6.1): a `ModelProvider` that writes one authored
 * placeholder letter, word by word, on the device. No network, no spend. Used only while the composition root
 * has not wired `chat` (the relay provider from PR #18 is wired by O). It obeys the port's invariants: one
 * terminal event and last, nothing after abort, never rejects.
 */
import { ModelKey, ProviderKind, UsdMicros } from '@slowglass/contracts';
import type { CallContext, ModelEvent, ModelProvider } from '@slowglass/core';
import { t } from '../../../shared/i18n/index';
import type { ChatModel } from '../../../shared/lib/index';

const KEY = ModelKey.parse('fixture');

async function* letterEvents(ctx: CallContext, name: string): AsyncGenerator<ModelEvent> {
  const aborted = (): boolean => ctx.signal.aborted;
  if (aborted()) return;
  yield { type: 'start', modelKey: KEY, providerModelId: 'fixture-letters-v0' };
  const words = t('lines.fixtureReply', { name })
    .split(' ')
    .map((w, i, all) => (i < all.length - 1 ? `${w} ` : w));
  for (const w of words) {
    await Promise.resolve();
    if (aborted()) return;
    yield { type: 'text_delta', text: w };
  }
  const usage = UsdMicros.parse(0);
  yield { type: 'usage', input: 0, output: words.length, cacheRead: 0, cacheWrite: 0, costMicros: usage };
  yield { type: 'finish', reason: 'stop', servedBy: { modelKey: KEY, serverFallback: false } };
}

export function createFixtureLettersModel(name: string): ChatModel {
  const provider: ModelProvider = {
    kind: ProviderKind.parse('fixture'),
    capabilities: () => undefined,
    stream: (_model, _req, ctx) => letterEvents(ctx, name),
  };
  return { provider, modelKey: KEY };
}
