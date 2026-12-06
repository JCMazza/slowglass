/**
 * `ollama` model adapter (relay). Local Ollama (OpenAI-compatible HTTP at http://localhost:11434/v1) for the dev route; plain fetch, no SDK. Never enabled in production.
 * Typed stub created by M0; owner W3. The factory parses `cfg` with the adapter's own zod schema.
 */
import { err, type ModelProviderFactory } from '@slowglass/core';

export const create: ModelProviderFactory<unknown> = () =>
  err({ kind: 'validation', code: 'UnsupportedVersion', boundary: 'env', paths: ['adapter', 'ollama'] });
