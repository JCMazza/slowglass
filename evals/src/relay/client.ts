/**
 * One eval turn against `POST /v1/turn` (SG-GPF-103). Frames are decoded as they arrive so the cost guard
 * can abort on the first `meta` frame that names a paid model (SG-GPF-108).
 * @complexity time O(response bytes) space O(frames)
 */
import { checkServed } from '../cost/guard';
import type { Observation } from '../grade/observation';
import { err, ok, type HarnessError, type Result } from '../lib/result';
import type { HttpPort, HttpResponse } from './http';
import { createSseSplitter, decodeData, observe, type Frame } from './sse';

export interface TurnCall {
  readonly http: HttpPort;
  readonly relayUrl: string;
  readonly body: Record<string, unknown>;
  /** `Authorization` header value: the install token (relay/token.ts). */
  readonly authorization: string;
  readonly allowPaid: boolean;
}

/** Appends decoded frames; returns an error when a frame trips the cost guard. */
function accept(
  data: readonly string[],
  frames: Frame[],
  allowPaid: boolean,
): Result<undefined, HarnessError> {
  for (const d of data) {
    const r = decodeData(d);
    if (r.kind === 'invalid') return err({ kind: 'network', code: 'BadStream', where: '/v1/turn' });
    if (r.kind === 'skip') continue;
    if (r.frame.type === 'meta') {
      const g = checkServed(r.frame.servedBy.modelKey, allowPaid);
      if (!g.ok) return g;
    }
    frames.push(r.frame);
  }
  return ok(undefined);
}

async function drain(
  res: HttpResponse,
  allowPaid: boolean,
  abort: () => void,
): Promise<Result<Frame[], HarnessError>> {
  const split = createSseSplitter();
  const frames: Frame[] = [];
  for (;;) {
    const chunk = await res.read();
    if (!chunk.ok) return chunk;
    const data = chunk.value === null ? split.end() : split.push(chunk.value);
    const a = accept(data, frames, allowPaid);
    if (!a.ok) {
      abort();
      return a;
    }
    if (chunk.value === null) return ok(frames);
  }
}

export async function runTurn(c: TurnCall): Promise<Result<Observation, HarnessError>> {
  const ac = new AbortController();
  const url = `${c.relayUrl.replace(/\/+$/u, '')}/v1/turn`;
  const res = await c.http({
    url,
    body: JSON.stringify(c.body),
    signal: ac.signal,
    headers: { authorization: c.authorization },
  });
  if (!res.ok) return res;
  if (res.value.status !== 200)
    return err({ kind: 'network', code: 'BadStatus', where: `/v1/turn ${String(res.value.status)}` });
  const frames = await drain(res.value, c.allowPaid, () => {
    ac.abort();
  });
  return frames.ok ? ok(observe(frames.value)) : frames;
}
