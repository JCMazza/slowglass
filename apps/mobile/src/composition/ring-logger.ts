/**
 * The pre-consent Logger (privacy spec D6): records go to an on-device ring buffer of 256 entries that
 * the user can read and share by hand. No vendor sink until telemetry consent (SG-TEL-002).
 * Error records keep kind + code only (a Defect logs as `defect/Defect`), never message, cause or values:
 * Defect messages are free text and may interpolate values (`assertNever`, `invariant`).
 */
import { Defect, type Clock, type Logger, type LogRecord, type LogSink } from '@slowglass/core';

export const RING_CAPACITY = 256;

export interface RingBufferSink extends LogSink {
  snapshot(): readonly LogRecord[];
}

/** @complexity write O(1) amortized, snapshot O(n) */
export function createRingBufferSink(capacity: number = RING_CAPACITY): RingBufferSink {
  const buf: LogRecord[] = [];
  let start = 0;
  return {
    write(rec) {
      if (buf.length < capacity) {
        buf.push(rec);
        return;
      }
      buf[start] = rec;
      start = (start + 1) % capacity;
    },
    snapshot: () => [...buf.slice(start), ...buf.slice(0, start)],
  };
}

export function createLogger(clock: Clock, sink: LogSink): Logger {
  const at = (): number => clock.now();
  return {
    debug(event, attrs) {
      sink.write({ level: 'debug', at: at(), event, attrs });
    },
    info(event, attrs) {
      sink.write({ level: 'info', at: at(), event, attrs });
    },
    warn(event, attrs) {
      sink.write({ level: 'warn', at: at(), event, attrs });
    },
    error(e) {
      sink.write(
        e instanceof Defect
          ? { level: 'error', at: at(), kind: 'defect', code: 'Defect' }
          : { level: 'error', at: at(), kind: e.kind, code: 'code' in e ? e.code : e.reason },
      );
    },
  };
}
