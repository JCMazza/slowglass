/** A query result that re-emits when its tables change (driver table-change hooks). */
export type Unsubscribe = () => void;

export interface LiveQuery<T> {
  /** Synchronous snapshot for useSyncExternalStore. */
  current(): T;
  subscribe(onChange: () => void): Unsubscribe;
}
