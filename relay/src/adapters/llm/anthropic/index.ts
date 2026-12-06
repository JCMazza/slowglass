/**
 * `anthropic` model adapter (relay). Claude via @anthropic-ai/sdk (maxRetries 0). Built and contract-tested with fixtures; no paid calls until the founder says "ready".
 * Typed stub created by M0; owner W3. The factory parses `cfg` with the adapter's own zod schema.
 */
import { err, type ModelProviderFactory } from '@slowglass/core';

export const create: ModelProviderFactory<unknown> = () =>
  err({ kind: 'validation', code: 'UnsupportedVersion', boundary: 'env', paths: ['adapter', 'anthropic'] });
