/**
 * The one closed error taxonomy (STANDARDS §4.2). Plain readonly objects, not Error subclasses: they
 * serialize across SSE, the Worker, native bridges and backups, need no instanceof, and are safe to log
 * by kind/code. `cause` is kept for local debugging and is never serialized or logged.
 *
 * Code lists are `as const` arrays so the union types, the policy tables and the error-copy catalogue
 * are all derived from one source.
 */
import type { EpochMs, ModelKey, ProviderId, RecipientId, TurnId } from '@slowglass/contracts';

export const VALIDATION_CODES = ['SchemaMismatch', 'OutOfRange', 'Malformed', 'UnsupportedVersion'] as const;
export const STORAGE_CODES = [
  'CipherUnavailable',
  'WrongKeyOrCorrupt',
  'DeviceLocked',
  'KeyMissing',
  'KeyInvalidated',
  'MigrationFailed',
  'DiskFull',
  'Busy',
  'Constraint',
  'TombstoneBlocked',
  'NotFound',
] as const;
export const NETWORK_CODES = [
  'Offline',
  'Timeout',
  'HttpStatus',
  'ProtocolError',
  'AttestationFailed',
  'TokenExpired',
] as const;
/**
 * Normalized across every model adapter. StreamDropped: partial text kept, a signed continuation follows.
 * DuplicateTurn and LeaseExpired are relay signals (SPEC-005 SG-RELAY-031/032): this `(clientTurnId, step)`
 * cannot go on, so the device restarts the turn once under a fresh id (SG-RELAY-034). Never retried as is.
 */
export const PROVIDER_CODES = [
  'RateLimited',
  'Overloaded',
  'Unavailable',
  'Timeout',
  'QuotaExhausted',
  'ContextOverflow',
  'CapabilityMissing',
  'DeviceModelUnavailable',
  'NotForeground',
  'ContentFiltered',
  'OutputInvalid',
  'StreamDropped',
  'InvalidRequest',
  'Auth',
  'AdapterBug',
  'DuplicateTurn',
  'LeaseExpired',
] as const;
export const PLATFORM_CODES = [
  'PermissionDenied',
  'NativeModuleMissing',
  'NotSupported',
  'ExactAlarmDenied',
] as const;
export const CONSENT_CODES = [
  'ConsentMissing',
  'ConsentRevoked',
  'DisclosureChanged',
  'AgeNotConfirmed',
] as const;
/** MemoryWriteRejected (SPEC-023): the memory-write gate refused a note candidate; silent, counters only. */
export const SAFETY_CODES = [
  'PolicyBlocked',
  'InjectionSuspected',
  'ErrandTierDenied',
  'MemoryWriteRejected',
] as const;
export const DOMAIN_CODES = [
  'NoteNotFound',
  'NoteImmutable',
  'ShotLogConflict',
  'ScheduleInvalid',
  'MandatoryOverflow',
  'AllowanceDeferred',
  'FeatureLocked',
  'PersonaVersionPinned',
  'BackupVersionUnsupported',
  'HouseholdMoved',
] as const;
export const CANCEL_REASONS = ['user', 'unmount', 'superseded', 'timeout', 'background'] as const;
export const BOUNDARIES = [
  'http',
  'sse',
  'db',
  'kv',
  'secure-store',
  'route-params',
  'notification',
  'backup-import',
  'model-output',
  'tool-args',
  'native',
  'env',
  'worker-request',
  /** SPEC-023: a signed content bundle (Reference Shelf, persona lines) failed verification. */
  'content-bundle',
] as const;

export type ValidationCode = (typeof VALIDATION_CODES)[number];
export type StorageCode = (typeof STORAGE_CODES)[number];
export type NetworkCode = (typeof NETWORK_CODES)[number];
export type ProviderCode = (typeof PROVIDER_CODES)[number];
export type PlatformCode = (typeof PLATFORM_CODES)[number];
export type ConsentCode = (typeof CONSENT_CODES)[number];
export type SafetyCode = (typeof SAFETY_CODES)[number];
export type DomainCode = (typeof DOMAIN_CODES)[number];
export type CancelReason = (typeof CANCEL_REASONS)[number];
export type Boundary = (typeof BOUNDARIES)[number];

type E<K extends string, C extends string, X = object> = Readonly<{ kind: K; code: C; cause?: unknown } & X>;

export type ValidationError = E<
  'validation',
  ValidationCode,
  { boundary: Boundary; paths: readonly string[] }
>;
export type StorageError = E<'storage', StorageCode, { table?: string; from?: number; to?: number }>;
export type NetworkError = E<'network', NetworkCode, { status?: number }>;
export type ProviderError = E<
  'provider',
  ProviderCode,
  { providerId: ProviderId; modelKey: ModelKey; retryAfterMs?: number; afterFirstToken: boolean }
>;
export type PlatformError = E<'platform', PlatformCode>;
export type ConsentError = E<'consent', ConsentCode, { recipientId?: RecipientId }>;
export type SafetyError = E<'safety', SafetyCode, { turnId?: TurnId }>;
export type DomainError<C extends DomainCode = DomainCode> = E<'domain', C, { retryAt?: EpochMs }>;
export type CancelledError = Readonly<{ kind: 'cancelled'; reason: CancelReason }>;

export type AppError =
  | ValidationError
  | StorageError
  | NetworkError
  | ProviderError
  | PlatformError
  | ConsentError
  | SafetyError
  | DomainError
  | CancelledError;
export type ErrorKind = AppError['kind'];

/** A bug or broken invariant. Thrown, never returned. Caught by error boundaries and global handlers. */
export class Defect extends Error {
  override readonly name = 'Defect';
}

export function invariant(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Defect(msg);
}

export function assertNever(x: never): never {
  throw new Defect(`Unhandled variant: ${typeof x === 'object' ? 'object' : String(x)}`);
}
