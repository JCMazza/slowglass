/** FullTextIndex port: SQLite FTS5 (W2). Queries are escaped by the adapter, never interpolated. */
import type { AsyncResult } from '../result';
import type { StorageError } from '../errors/taxonomy';

export interface FullTextHit {
  readonly id: string;
  /** bm25, lower is better (FTS5 convention). */
  readonly rank: number;
}

export interface FullTextIndex {
  search(query: string, limit: number): AsyncResult<readonly FullTextHit[], StorageError>;
}
