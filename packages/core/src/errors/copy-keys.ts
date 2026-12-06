/**
 * The error-copy catalogue keys: every key `userMessageKey` can return, derived from the taxonomy's code
 * lists. The i18n catalogue (W4) must define each one in plain, kind language with no codes or jargon;
 * a CI test checks the catalogue against ERROR_COPY_KEYS.
 *
 * TODO(guardrails-spec): docs/specs/connectivity-and-errors.md is not written yet. When it lands, its
 * catalogue (degraded-surface copy, 988 line, outbox states) is folded in here through a contracts PR.
 * The connectivity keys below are the v0 stubs named by 06 §5.4/§5.5 and STANDARDS §4.3.
 */
import { DOMAIN_CODES, STORAGE_CODES, type DomainCode, type StorageCode } from './taxonomy';

const FIXED_KEYS = [
  'errors.provider.continuing',
  'errors.provider.letterLater',
  'errors.network.offline',
  'errors.network.flaky',
  'errors.consent.needed',
  'errors.validation.generic',
  'errors.platform.generic',
  'errors.safety.generic',
  'errors.none',
] as const;

export type ErrorCopyKey =
  | (typeof FIXED_KEYS)[number]
  | `errors.storage.${StorageCode}`
  | `errors.domain.${DomainCode}`;

const storageKey = (c: StorageCode): ErrorCopyKey => `errors.storage.${c}`;
const domainKey = (c: DomainCode): ErrorCopyKey => `errors.domain.${c}`;

export const ERROR_COPY_KEYS: readonly ErrorCopyKey[] = Object.freeze([
  ...FIXED_KEYS,
  ...STORAGE_CODES.map(storageKey),
  ...DOMAIN_CODES.map(domainKey),
]);

/**
 * Degraded-surface copy keys (06 §5.4 L2/L3, §5.7 Error 1027). Every degraded surface also shows the plain
 * 988/741741 line, which is a separate, always-bundled string (crisis copy never depends on this table).
 * TODO(guardrails-spec): confirm names against docs/specs/connectivity-and-errors.md.
 */
export const DEGRADED_COPY_KEYS = [
  'degraded.dozing', // L2: "Hollis is dozing in the sun; back at 7:00"
  'degraded.lettersMode', // L3 / relay unavailable: offline features + letter-later outbox
  'degraded.inkDrying', // Free-tier ink-well soft landing between sessions
  'degraded.gatheringThoughts', // StreamDropped: the outbox sends the signed continuation automatically
] as const;
export type DegradedCopyKey = (typeof DEGRADED_COPY_KEYS)[number];
