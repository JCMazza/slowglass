/**
 * The Slowglass SSE union → ModelEvents (06 §4.3 `relay` adapter). Every `data:` payload is JSON-parsed and
 * zod-validated with the contracts' `decodeFrame`; unknown frame types and invalid frames are skipped
 * (SG-RELAY-011), so older apps keep working against newer relays. Relay-only frames (safety, quota, mood,
 * replace) produce no event; the provider hands every frame to the `observe` hook.
 *
 * One `error` frame is not a failure: `domain/AllowanceDeferred` is the soft landing (SPEC-006 SG-LIMIT-007).
 * It ends the stream with that domain error and `retryAt` on the device clock (now + the relay's
 * `retryAfterMs`), so the chat shows the LIM-01 / LIM-03 card instead of a "problem on our side" alert.
 */
import { EpochMs, ModelKey, ProviderId, UsdMicros, decodeFrame, type SseFrame } from '@slowglass/contracts';
import {
  CONSENT_CODES,
  PROVIDER_CODES,
  parseJsonAt,
  type Clock,
  type ConsentCode,
  type ModelEvent,
  type ModelStreamError,
  type ProviderCode,
} from '@slowglass/core';
import * as z from 'zod';

export const RELAY_PROVIDER_ID = ProviderId.parse('relay');
const UNKNOWN_MODEL = ModelKey.parse('relay');

/**
 * Incremental SSE splitter: bytes in, complete `data` payloads out. Comment lines (`: hb` heartbeats),
 * `event:` and `id:` lines are ignored. Carries only the unterminated tail.
 * @complexity time O(chunk) amortized space O(longest event)
 */
export class SseSplitter {
  private readonly decoder = new TextDecoder();
  private tail = '';

  feed(chunk: Uint8Array | null): readonly string[] {
    const text = chunk === null ? this.decoder.decode() : this.decoder.decode(chunk, { stream: true });
    const all = (this.tail + text).replace(/\r\n?/g, '\n');
    const blocks = all.split('\n\n');
    this.tail = chunk === null ? '' : (blocks.pop() ?? '');
    return blocks.flatMap((b) => {
      const data = b
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(l.startsWith('data: ') ? 6 : 5));
      return data.length > 0 ? [data.join('\n')] : [];
    });
  }
}

const isProviderCode = (c: string): c is ProviderCode => PROVIDER_CODES.some((x) => x === c);
const isConsentCode = (c: string): c is ConsentCode => CONSENT_CODES.some((x) => x === c);

/** Decodes one payload; null for unknown or invalid frames (skipped). */
export function parseFrame(payload: string): SseFrame | null {
  const json = parseJsonAt(z.unknown(), payload, 'sse');
  if (!json.ok) return null;
  const d = decodeFrame(json.value);
  return d.kind === 'frame' ? d.frame : null;
}

/** One decoder per HTTP response. @complexity O(1) per frame plus its text */
export class FrameDecoder {
  private modelKey: ModelKey = UNKNOWN_MODEL;
  private serverFallback = false;
  private started = false;
  private text = false;
  private terminal = false;
  private readonly clock: Pick<Clock, 'now'>;

  /** `clock` is the device clock: it dates the soft landing's `retryAt`. */
  constructor(clock: Pick<Clock, 'now'>) {
    this.clock = clock;
  }

  get sawText(): boolean {
    return this.text;
  }

  get done(): boolean {
    return this.terminal;
  }

  /** A provider error scoped to the model that served the step so far. */
  providerError(code: ProviderCode, afterFirstToken: boolean, retryAfterMs?: number): ModelEvent {
    const error: ModelStreamError = {
      kind: 'provider',
      code,
      providerId: RELAY_PROVIDER_ID,
      modelKey: this.modelKey,
      afterFirstToken,
      ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
    };
    this.terminal = true;
    return { type: 'error', error, afterFirstToken };
  }

  frame(f: SseFrame): readonly ModelEvent[] {
    if (this.terminal) return [];
    switch (f.type) {
      case 'meta':
        return this.meta(f.servedBy);
      case 'delta':
        this.text = true;
        return [{ type: 'text_delta', text: f.text }];
      case 'tool_call':
        return [
          { type: 'tool_call_start', id: f.id, name: f.name },
          { type: 'tool_call_end', id: f.id, args: f.args },
        ];
      case 'usage':
        return [{ ...f, type: 'usage', costMicros: UsdMicros.parse(0) }];
      case 'done':
        return this.finish(f.finishReason);
      case 'error':
        return [this.error(f)];
      case 'mood':
      case 'safety':
      case 'replace':
      case 'quota':
        return [];
    }
  }

  /** A second `meta` is the relay continuing on the next chain entry inside the same response: no event. */
  private meta(servedBy: { readonly modelKey: ModelKey; readonly serverFallback: boolean }): ModelEvent[] {
    this.modelKey = servedBy.modelKey;
    this.serverFallback = servedBy.serverFallback;
    if (this.started) return [];
    this.started = true;
    return [{ type: 'start', modelKey: servedBy.modelKey, providerModelId: 'relay' }];
  }

  private finish(reason: Extract<SseFrame, { type: 'done' }>['finishReason']): ModelEvent[] {
    this.terminal = true;
    const servedBy = { modelKey: this.modelKey, serverFallback: this.serverFallback };
    return reason === 'refusal'
      ? [{ type: 'finish', reason, refusal: { category: null }, servedBy }]
      : [{ type: 'finish', reason, servedBy }];
  }

  private error(f: Extract<SseFrame, { type: 'error' }>): ModelEvent {
    const after = f.afterFirstToken || this.text;
    if (f.kind === 'consent') {
      this.terminal = true;
      const code = isConsentCode(f.code) ? f.code : 'ConsentMissing';
      return { type: 'error', error: { kind: 'consent', code }, afterFirstToken: after };
    }
    if (f.kind === 'domain' && f.code === 'AllowanceDeferred') return this.softLanding(f.retryAfterMs);
    const fallback: ProviderCode = f.kind === 'validation' ? 'InvalidRequest' : 'Unavailable';
    return this.providerError(isProviderCode(f.code) ? f.code : fallback, after, f.retryAfterMs);
  }

  /**
   * The soft landing (SG-LIMIT-007): no reply was started and none will be; what the person typed stays
   * theirs. `retryAt` is absent when the relay named no wait (the card then omits the time).
   */
  private softLanding(retryAfterMs: number | undefined): ModelEvent {
    this.terminal = true;
    const retryAt =
      retryAfterMs === undefined ? {} : { retryAt: EpochMs.parse(this.clock.now() + retryAfterMs) };
    return {
      type: 'error',
      error: { kind: 'domain', code: 'AllowanceDeferred', ...retryAt },
      afterFirstToken: false,
    };
  }
}
