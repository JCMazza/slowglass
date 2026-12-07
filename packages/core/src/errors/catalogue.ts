/**
 * The error-copy catalogue (SPEC-025 §6.7.7–§6.7.8, folded into core v0 by M0). Every user-facing error is
 * one CatalogueId; its words live in the i18n catalogue (W4) under `errors.<ID>.title|body|fallback|flavour`,
 * in plain, kind language with no codes or jargon. `resolveCatalogueId` is the single AppError → copy
 * decision (STANDARDS §4.3); COPY_BY_STATE does the same for chat-turn states. The per-ID presentation
 * table (`ERROR_COPY`: register, surface, actions, 988 line, honesty preconditions) is W4's content slice.
 */
import type { ReachKind } from '../ports/connectivity';
import type {
  AppError,
  Boundary,
  ConsentError,
  DomainError,
  NetworkError,
  PlatformError,
  ProviderError,
  SafetyError,
  StorageError,
  ValidationError,
} from './taxonomy';
import { assertNever } from './taxonomy';
import type { CatalogueId, CopyDecision } from './catalogue-ids';

/** Everything `resolveCatalogueId` may look at besides the error itself. All content-free. */
export interface CopyContext {
  readonly reach: ReachKind;
  readonly afterFirstFrame: boolean;
  readonly edgeReached: boolean;
  /** Retries and fallbacks for this step are spent (or the checkpoint expired). */
  readonly chainExhausted: boolean;
  readonly boundary?: Boundary;
  readonly capability?: 'notifications' | 'calendar' | 'camera' | 'photos' | 'other';
  readonly breaker?: 'L2' | 'L3';
  readonly surface: 'pane' | 'bench' | 'sheet' | 'boot';
  /** The error surfaced in an errand (CapabilityMissing → AI-05). */
  readonly errand?: boolean;
  /** A probation install (AllowanceDeferred → LIM-03). */
  readonly probation?: boolean;
}

/** Status 1027 stands for Cloudflare's "Workers daily request limit" (sent as an error code, not a status). */
export const CF_DAILY_LIMIT = 1027;

function network(e: NetworkError, ctx: CopyContext): CopyDecision {
  switch (e.code) {
    case 'Offline':
      return 'NET-01';
    case 'Timeout':
      if (!ctx.chainExhausted) return 'NET-03';
      return ctx.edgeReached ? 'SRV-01' : 'NET-01';
    case 'HttpStatus':
      return httpStatus(e.status ?? 0);
    case 'ProtocolError':
      if (ctx.reach === 'portal') return 'NET-02';
      return ctx.afterFirstFrame ? 'CHAT-02' : 'CHAT-05';
    case 'AttestationFailed':
      return 'ATT-01';
    case 'TokenExpired':
      return 'ATT-02';
    default:
      return assertNever(e.code);
  }
}

function httpStatus(status: number): CatalogueId {
  if (status === CF_DAILY_LIMIT) return 'SRV-01b';
  if (status >= 500) return 'SRV-01';
  const byStatus: Readonly<Record<number, CatalogueId>> = {
    429: 'SRV-02',
    401: 'ATT-02',
    426: 'SRV-05',
    413: 'CHAT-06',
  };
  return byStatus[status] ?? 'CHAT-05';
}

/** Transient upstream trouble: silent while the chain still has a fallback. */
function transient(ctx: CopyContext, afterFirst: boolean, exhausted: CatalogueId): CopyDecision {
  if (!ctx.chainExhausted) return 'SILENT';
  return afterFirst ? 'CHAT-02' : exhausted;
}

/**
 * The relay's restart signals (SPEC-005 SG-RELAY-034/035, SPEC-025 SG-NET-054). Silent while the relay
 * provider restarts the turn once. After that: the partial reply stays with "Ask him to go on" (CHAT-03),
 * or the saved letter offers "Send again" (CHAT-08). Never the "our side" alert of InvalidRequest.
 */
function restartSignal(ctx: CopyContext, afterFirst: boolean): CopyDecision {
  if (!ctx.chainExhausted) return 'SILENT';
  return afterFirst ? 'CHAT-03' : 'CHAT-08';
}

function provider(e: ProviderError, ctx: CopyContext): CopyDecision {
  const afterFirst = ctx.afterFirstFrame || e.afterFirstToken;
  switch (e.code) {
    case 'RateLimited':
    case 'Overloaded':
    case 'Timeout':
      return transient(ctx, afterFirst, 'SRV-02');
    case 'Unavailable':
    case 'Auth':
      return transient(ctx, afterFirst, 'SRV-01');
    case 'QuotaExhausted':
      return ctx.breaker === 'L2' ? 'SRV-03' : 'SRV-04';
    case 'ContextOverflow':
      return ctx.chainExhausted ? 'UNK-03' : 'SILENT'; // the Brain repacks once first
    case 'CapabilityMissing':
      return ctx.errand === true ? 'AI-05' : 'SILENT';
    case 'DeviceModelUnavailable':
    case 'ContentFiltered':
    case 'NotForeground':
      return 'SILENT';
    case 'OutputInvalid':
      if (afterFirst) return 'CHAT-03';
      return ctx.chainExhausted ? 'UNK-03' : 'SILENT';
    case 'StreamDropped':
      return ctx.chainExhausted ? 'CHAT-03' : 'CHAT-02';
    case 'InvalidRequest':
    case 'AdapterBug':
      return 'CHAT-05';
    case 'DuplicateTurn':
    case 'LeaseExpired':
      return restartSignal(ctx, afterFirst);
    default:
      return assertNever(e.code);
  }
}

const STORAGE_COPY = {
  DiskFull: 'STO-01',
  KeyMissing: 'STO-02',
  KeyInvalidated: 'STO-02',
  WrongKeyOrCorrupt: 'STO-03',
  MigrationFailed: 'STO-04',
  CipherUnavailable: 'UNK-02',
  Busy: 'STO-05',
  DeviceLocked: 'STO-05',
  TombstoneBlocked: 'STO-06',
  NotFound: 'STO-07',
  Constraint: 'STO-08',
} as const satisfies Record<StorageError['code'], CatalogueId>;

function validation(e: ValidationError): CopyDecision {
  switch (e.boundary) {
    case 'model-output':
    case 'tool-args':
    case 'db':
    case 'kv':
    case 'secure-store':
    case 'content-bundle':
      return 'SILENT';
    case 'http':
    case 'sse':
    case 'worker-request':
      return e.code === 'OutOfRange' ? 'CHAT-06' : 'CHAT-05';
    case 'backup-import':
      return e.code === 'UnsupportedVersion' ? 'BAK-03' : 'BAK-08';
    case 'route-params':
    case 'notification':
      return 'LNK-01';
    case 'native':
    case 'env':
      return 'UNK-02';
    default:
      return assertNever(e.boundary);
  }
}

function platform(e: PlatformError, ctx: CopyContext): CatalogueId {
  switch (e.code) {
    case 'PermissionDenied':
      if (ctx.capability === 'notifications') return 'PRM-01';
      return ctx.capability === 'calendar' ? 'PRM-03' : 'PRM-04';
    case 'ExactAlarmDenied':
      return 'PRM-02';
    case 'NotSupported':
      return 'FEAT-01';
    case 'NativeModuleMissing':
      return 'FEAT-02';
    default:
      return assertNever(e.code);
  }
}

const CONSENT_COPY = {
  ConsentMissing: 'CNS-01',
  ConsentRevoked: 'CNS-01',
  DisclosureChanged: 'CNS-02',
  AgeNotConfirmed: 'CNS-03',
} as const satisfies Record<ConsentError['code'], CatalogueId>;

const SAFETY_COPY = {
  PolicyBlocked: 'AI-02',
  InjectionSuspected: 'AI-06',
  ErrandTierDenied: 'AI-04',
  MemoryWriteRejected: 'SILENT',
} as const satisfies Record<SafetyError['code'], CopyDecision>;

const DOMAIN_COPY = {
  AllowanceDeferred: 'LIM-01',
  FeatureLocked: 'LIM-04',
  HouseholdMoved: 'PAY-08',
  BackupVersionUnsupported: 'BAK-03',
  PersonaVersionPinned: 'DOM-04',
  NoteNotFound: 'STO-07',
  NoteImmutable: 'DOM-01',
  ShotLogConflict: 'DOM-02',
  ScheduleInvalid: 'DOM-03',
  MandatoryOverflow: 'DOM-05',
} as const satisfies Record<DomainError['code'], CatalogueId>;

/**
 * The one AppError → copy decision (SPEC-025 §6.7.8). Pure and exhaustive over every kind and code.
 * @complexity time O(1) space O(1)
 */
export function resolveCatalogueId(e: AppError, ctx: CopyContext): CopyDecision {
  switch (e.kind) {
    case 'network':
      return network(e, ctx);
    case 'provider':
      return provider(e, ctx);
    case 'storage':
      return STORAGE_COPY[e.code];
    case 'validation':
      return validation(e);
    case 'platform':
      return platform(e, ctx);
    case 'consent':
      return CONSENT_COPY[e.code];
    case 'safety':
      return SAFETY_COPY[e.code];
    case 'domain':
      return e.code === 'AllowanceDeferred' && ctx.probation === true ? 'LIM-03' : DOMAIN_COPY[e.code];
    case 'cancelled':
      return 'SILENT';
    default:
      return assertNever(e);
  }
}
