/**
 * `relay` model adapter (device). Makes the whole relay look like one provider: POSTs RelayTurnRequest and decodes the SSE union.
 * Typed stub created by M0; owner W3. The factory parses `cfg` with the adapter's own zod schema.
 */
import { err, type ModelProviderFactory } from '@slowglass/core';

export const create: ModelProviderFactory<unknown> = () =>
  err({ kind: 'validation', code: 'UnsupportedVersion', boundary: 'env', paths: ['adapter', 'relay'] });
