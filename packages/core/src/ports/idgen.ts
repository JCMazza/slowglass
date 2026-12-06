/** UUIDv7 generation (time-sortable idempotency keys and row ids). */
export interface IdGen {
  /** A fresh lowercase UUIDv7 string; callers brand it by parsing with the contracts schema. */
  uuidv7(): string;
}
