/**
 * Content-free relay logger (O-owned; STANDARDS §8). One JSON line per catalog event to Workers Logs.
 * The Logger port's typed catalogue rejects free-text attributes at compile time, and errors are written
 * as kind + code only: never `.message`, `.cause`, request bodies or model output.
 */
import type { AppError, Clock, Defect, Logger, LogRecord, LogSink } from '@slowglass/core';

/** The only console call in the relay. */
export const workersLogSink: LogSink = {
  write(rec: LogRecord) {
    // eslint-disable-next-line no-console -- Workers Logs ingests console output; records are content-free by type
    console.log(JSON.stringify(rec));
  },
};

export function createLogger(sink: LogSink, clock: Clock): Logger {
  const at = (): number => clock.now();
  return {
    debug: (event, attrs) => {
      sink.write({ level: 'debug', at: at(), event, attrs });
    },
    info: (event, attrs) => {
      sink.write({ level: 'info', at: at(), event, attrs });
    },
    warn: (event, attrs) => {
      sink.write({ level: 'warn', at: at(), event, attrs });
    },
    error: (e: AppError | Defect) => {
      sink.write(errorRecord(e, at()));
    },
  };
}

/** kind + code only. A Defect (a thrown bug) logs as `defect/Defect`, never its message. */
function errorRecord(e: AppError | Defect, at: number): LogRecord {
  if (!('kind' in e)) return { level: 'error', at, kind: 'defect', code: 'Defect' };
  return { level: 'error', at, kind: e.kind, code: e.kind === 'cancelled' ? e.reason : e.code };
}
