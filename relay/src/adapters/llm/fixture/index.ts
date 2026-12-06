/**
 * `fixture` model adapter (relay). Deterministic recorded streams (LLM_MODE=fixture). The production Worker refuses to start with it.
 * Typed stub created by M0; owner W3. The factory parses `cfg` with the adapter's own zod schema.
 */
import { err, type ModelProviderFactory } from '@slowglass/core';

export const create: ModelProviderFactory<unknown> = () =>
  err({ kind: 'validation', code: 'UnsupportedVersion', boundary: 'env', paths: ['adapter', 'fixture'] });
