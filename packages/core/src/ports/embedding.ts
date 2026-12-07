/** Mirrors ModelProvider for embeddings; the default is on-device, hosted is a fallback (06 §4.2). */
import type { AsyncResult } from '../result';
import type { CallContext, ModelStreamError } from './model';

export interface EmbeddingProvider {
  readonly modelId: string;
  readonly dim: number;
  embed(texts: readonly string[], ctx: CallContext): AsyncResult<Float32Array[], ModelStreamError>;
}
