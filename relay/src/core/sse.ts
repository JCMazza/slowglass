/**
 * SSE encoder for POST /v1/turn (O-owned; 06 §5.1, §5.7). Every frame is validated against the contracts
 * union before it is written, so the relay can never emit a frame the device would reject. Deltas are
 * coalesced into frames of >= 32 bytes or >= 30 ms (06 §5.7); any non-delta frame flushes first.
 */
import { SseFrame, type SseFrame as Frame } from '@slowglass/contracts';
import { Defect } from '@slowglass/core';

const enc = new TextEncoder();
const MAX_DELTA_CHARS = 4096;

/** One SSE event: `data: <json>\n\n`. JSON.stringify never emits raw newlines, so one data line suffices. */
function encodeFrame(frame: Frame): Uint8Array {
  return enc.encode(`data: ${JSON.stringify(frame)}\n\n`);
}

export const SSE_HEADERS = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
} as const;

export interface FrameSink {
  write(frame: Frame): Promise<void>;
  close(): Promise<void>;
  /** Ends the response abnormally (pending deltas dropped): the device sees a dropped stream, not a hang. */
  abort(): Promise<void>;
}

export interface CoalesceOptions {
  readonly minBytes: number;
  readonly maxDelayMs: number;
  readonly nowMs: () => number;
}

const DEFAULT_COALESCE: Omit<CoalesceOptions, 'nowMs'> = { minBytes: 32, maxDelayMs: 30 };

/**
 * A frame sink over a WritableStream. Throws Defect on a frame that fails the contract (a relay bug).
 * @complexity time O(frame bytes) per write space O(pending delta)
 */
export function createFrameSink(
  writable: WritableStream<Uint8Array>,
  opts: Partial<CoalesceOptions> = {},
): FrameSink {
  const o: CoalesceOptions = { ...DEFAULT_COALESCE, nowMs: () => Date.now(), ...opts };
  const writer = writable.getWriter();
  const state = { pending: '', since: 0 };

  const emit = async (frame: Frame): Promise<void> => {
    const checked = SseFrame.safeParse(frame);
    if (!checked.success) throw new Defect(`relay emitted an invalid ${frame.type} frame`);
    await writer.write(encodeFrame(checked.data));
  };
  const flush = async (): Promise<void> => {
    if (state.pending === '') return;
    const text = state.pending;
    state.pending = '';
    // DeltaFrame caps text at 8192; split rather than reject an unusually large upstream chunk.
    for (let i = 0; i < text.length; i += MAX_DELTA_CHARS) {
      await emit({ type: 'delta', text: text.slice(i, i + MAX_DELTA_CHARS) });
    }
  };

  return {
    async write(frame) {
      if (frame.type !== 'delta') {
        await flush();
        await emit(frame);
        return;
      }
      if (state.pending === '') state.since = o.nowMs();
      state.pending += frame.text;
      const due =
        enc.encode(state.pending).byteLength >= o.minBytes || o.nowMs() - state.since >= o.maxDelayMs;
      if (due) await flush();
    },
    async close() {
      await flush();
      await writer.close();
    },
    async abort() {
      state.pending = '';
      await writer.abort(new Defect('turn step failed'));
    },
  };
}
