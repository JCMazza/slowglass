/**
 * The Logger port with a typed event catalogue (STANDARDS §8). Privacy comes from the types: an attribute
 * may be a number, a boolean, null, a branded ID or a string literal union. A wide `string` is rejected
 * at compile time, so message text, note text, names and doses cannot be passed at all.
 * Adding an event is a reviewed contract change.
 */
import type { ModelKey, NoteId, ProviderId, RouteId, TurnId } from '@slowglass/contracts';
import type { AppError, Defect, ErrorKind, ProviderCode } from '../errors/taxonomy';

export interface LogEvents {
  'app.start': { coldStartMs: number };
  'chat.turn.start': { turnId: TurnId; route: RouteId; locality: 'device' | 'relay' };
  'chat.turn.first_token': { turnId: TurnId; ttftMs: number };
  'chat.turn.end': { turnId: TurnId; outTokens: number; finished: boolean };
  'provider.retry': { providerId: ProviderId; modelKey: ModelKey; attempt: number; delayMs: number };
  'provider.fallback': { from: ModelKey; to: ModelKey; code: ProviderCode };
  'memory.retrieve': { candidates: number; returned: number; ms: number; vecAvailable: boolean };
  'memory.forget': { noteId: NoteId; versions: number; ms: number };
  'notify.reconcile': { desired: number; pending: number; scheduled: number; cancelled: number };
  'sse.frame.unknown': { count: number };
}
export type LogEventName = keyof LogEvents;

type Safe = number | boolean | null | TurnId | ProviderId | ModelKey | NoteId | RouteId;
type IsLiteral<T> = T extends string ? (string extends T ? false : true) : false;
type CheckAttrs<A> = {
  [P in keyof A]: A[P] extends Safe ? A[P] : IsLiteral<A[P]> extends true ? A[P] : never;
};
export type CheckedLogEvents = { [K in keyof LogEvents]: CheckAttrs<LogEvents[K]> };
/** Compile-time guard: fails to compile if any attribute is a wide `string`. */
type Guard = LogEvents extends CheckedLogEvents ? true : never;
export const LOG_CATALOG_IS_SAFE: Guard = true;

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogRecord =
  | {
      readonly level: Exclude<LogLevel, 'error'>;
      readonly at: number;
      readonly event: LogEventName;
      readonly attrs: Readonly<LogEvents[LogEventName]>;
    }
  | {
      readonly level: 'error';
      readonly at: number;
      readonly kind: ErrorKind | 'defect';
      readonly code: string;
    };

export interface Logger {
  debug<K extends LogEventName>(event: K, attrs: Readonly<LogEvents[K]>): void;
  info<K extends LogEventName>(event: K, attrs: Readonly<LogEvents[K]>): void;
  warn<K extends LogEventName>(event: K, attrs: Readonly<LogEvents[K]>): void;
  /** Records kind + code (+ stack for Defect). Never message, cause or values. */
  error(e: AppError | Defect): void;
}

export interface LogSink {
  write(rec: LogRecord): void;
}
