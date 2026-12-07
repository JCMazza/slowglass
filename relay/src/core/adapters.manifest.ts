/**
 * GENERATED FILE. Do not edit by hand. Source: adapter.json files (relay runtime). Regenerate with `pnpm gen`.
 * The ProviderKind registry (Abstract Factory) imported by the composition root.
 */
import { create as createAnthropic } from '../adapters/llm/anthropic/index';
import { create as createFixture } from '../adapters/llm/fixture/index';
import { create as createOllama } from '../adapters/llm/ollama/index';
import { create as createOpenaiCompat } from '../adapters/llm/openai-compat/index';

export const MODEL_FACTORIES = {
  anthropic: createAnthropic,
  fixture: createFixture,
  ollama: createOllama,
  'openai-compat': createOpenaiCompat,
} as const;

export type ManifestProviderKind = keyof typeof MODEL_FACTORIES;
