/**
 * MemoryRepository port (W2 implements in packages/memory + packages/storage). Field Notes are
 * subject/predicate/object facts with validity, provenance, pencil/ink status and sensitivity.
 * v0 shape: W2's memory spec refines it through a contracts PR.
 */
import type { EpochMs, NoteId } from '@slowglass/contracts';
import type { AsyncResult } from '../result';
import type { DomainError, StorageError } from '../errors/taxonomy';

export type NoteStatus = 'pencil' | 'ink' | 'struck';
export type NoteSensitivity = 'none' | 'personal' | 'health';

export interface FieldNote {
  readonly id: NoteId;
  readonly subject: string;
  readonly predicate: string;
  readonly object: string;
  readonly status: NoteStatus;
  readonly pinned: boolean;
  readonly sensitivity: NoteSensitivity;
  readonly validFrom: EpochMs;
  readonly validTo: EpochMs | null;
  /** Where the note came from: a turn, a check-in, the user. */
  readonly source: { readonly kind: 'turn' | 'checkin' | 'user' | 'import'; readonly ref: string };
}

export interface RetrievalQuery {
  readonly text: string;
  readonly limit: number;
  readonly now: EpochMs;
  readonly includeHealth: boolean;
}

export interface MemoryRepository {
  retrieve(q: RetrievalQuery): AsyncResult<readonly FieldNote[], StorageError>;
  get(id: NoteId): AsyncResult<FieldNote, StorageError | DomainError<'NoteNotFound'>>;
  /** "Forget" is physical and tombstoned: the fact can never be re-extracted (SG-MEM-002). */
  forget(id: NoteId): AsyncResult<{ readonly versions: number }, StorageError | DomainError<'NoteNotFound'>>;
}
