/**
 * `openai-compat` model adapter (relay). Other hosted OpenAI-compatible APIs, Workers AI, vLLM; host quirks live in caps + a quirks table.
 * Typed stub created by M0; owner W3. The factory parses `cfg` with the adapter's own zod schema.
 */
import { err, type ModelProviderFactory } from '@slowglass/core';

export const create: ModelProviderFactory<unknown> = () =>
  err({
    kind: 'validation',
    code: 'UnsupportedVersion',
    boundary: 'env',
    paths: ['adapter', 'openai-compat'],
  });
