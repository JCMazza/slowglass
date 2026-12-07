/**
 * ConsentLedger port (privacy spec §6.3). Implemented in packages/privacy (W6), the only ConsentToken minter.
 * State machine per key (§6.4): unknown → granted | declined; granted → withdrawn | stale (notice changed).
 */
import type {
  ConsentEventRow,
  ConsentKey,
  ConsentState,
  DataRecipient,
  Purpose,
  ConsentToken,
} from '@slowglass/contracts/privacy';
import type { AsyncResult, Result } from '../result';
import type { ConsentError, StorageError } from '../errors/taxonomy';
import type { Unsubscribe } from './live-query';

export type NewConsentEvent = Omit<ConsentEventRow, 'id' | 'at'>;

export interface ConsentLedger {
  record(e: NewConsentEvent): AsyncResult<undefined, StorageError>;
  /** @complexity time O(1) (in-memory projection of the latest event per key) */
  state(key: ConsentKey): ConsentState;
  /** The gate: a cloud call cannot compile without the returned token. */
  require(purpose: Purpose, recipient: DataRecipient | null): Result<ConsentToken, ConsentError>;
  subscribe(onChange: () => void): Unsubscribe;
}
