/**
 * Anthropic stream decoding (pure half of the wire adapter; 06 §4.3). Raw `messages.create({stream:true})`
 * events → ModelEvents. The same `event()` serves the SDK iterator (production) and the byte-level
 * `bytes()` (recorded SSE goldens), so both paths are tested on identical code.
 * - input_json_delta fragments are pushed to an array and parsed once at block stop (O(A), not O(A²));
 * - thinking / redacted_thinking → reasoning_block (opaque, replayed to the same model only);
 * - stop_reason 'refusal' → finish{reason:'refusal', refusal:{category}};
 * - usage carries cache read and write tokens.
 */
import type Anthropic from '@anthropic-ai/sdk';
import * as z from 'zod';
import { ProviderKind, type FinishReason } from '@slowglass/contracts';
import { parseJsonAt, type ModelEvent, type ProviderModel } from '@slowglass/core';
import { parseArgs, SseLines, usageEvent } from '../_shared/index';

type RawEvent = Anthropic.Messages.RawMessageStreamEvent;
type Delta = Anthropic.Messages.RawContentBlockDeltaEvent['delta'];

interface ThinkingBlock {
  readonly kind: 'thinking';
  readonly text: string[];
  readonly sig: string[];
}
interface ToolBlock {
  readonly kind: 'tool';
  readonly id: string;
  readonly args: string[];
}
type OpenBlock =
  | { readonly kind: 'text' }
  | ToolBlock
  | ThinkingBlock
  | { readonly kind: 'redacted'; readonly data: string }
  | { readonly kind: 'other' };

const ANTHROPIC = ProviderKind.parse('anthropic');

const FINISH: Readonly<Record<Anthropic.Messages.StopReason, FinishReason>> = {
  end_turn: 'stop',
  stop_sequence: 'stop',
  max_tokens: 'length',
  model_context_window_exceeded: 'length',
  tool_use: 'tool_calls',
  refusal: 'refusal',
  pause_turn: 'other',
};

const toolDelta = (open: ToolBlock, fragment: string): ModelEvent[] => {
  open.args.push(fragment);
  return fragment === '' ? [] : [{ type: 'tool_call_delta', id: open.id, argsFragment: fragment }];
};

const thinkingDelta = (open: ThinkingBlock, d: Delta): void => {
  if (d.type === 'thinking_delta') open.text.push(d.thinking);
  if (d.type === 'signature_delta') open.sig.push(d.signature);
};

/** Mid-stream SSE `error` event (e.g. overloaded_error after the first token). */
const StreamError = z.looseObject({
  type: z.literal('error'),
  error: z.looseObject({ type: z.string() }),
});
const KnownEvent = z.looseObject({
  type: z.enum([
    'message_start',
    'content_block_start',
    'content_block_delta',
    'content_block_stop',
    'message_delta',
    'message_stop',
    'ping',
  ]),
});

/** The KnownEvent check narrowed `type`; the rest of the payload is the SDK wire shape. */
function rawEvent(v: z.infer<typeof KnownEvent>): RawEvent {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- wire shape owned by the SDK types
  return v as unknown as RawEvent;
}

export type ByteOutcome =
  | { readonly kind: 'events'; readonly events: readonly ModelEvent[] }
  | { readonly kind: 'upstream-error'; readonly events: readonly ModelEvent[]; readonly errorType: string };

/** One decoder per stream. @complexity time O(bytes) space O(open blocks) */
export class AnthropicDecoder {
  private readonly model: ProviderModel;
  private readonly blocks = new Map<number, OpenBlock>();
  private readonly sse = new SseLines();
  private usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  private stopReason: Anthropic.Messages.StopReason | null = null;
  private refusalCategory: string | null = null;
  private finished = false;
  private textSeen = false;

  constructor(model: ProviderModel) {
    this.model = model;
  }

  /** True once the single finish has been emitted. */
  get done(): boolean {
    return this.finished;
  }

  /** True once any text reached the caller (errors after this are mid-stream). */
  get sawText(): boolean {
    return this.textSeen;
  }

  /** One raw SDK event → zero or more ModelEvents. `message_stop` emits usage then the single finish. */
  event(e: RawEvent): readonly ModelEvent[] {
    switch (e.type) {
      case 'message_start':
        return this.start(e.message);
      case 'content_block_start':
        return this.startBlock(e);
      case 'content_block_delta':
        return this.delta(e);
      case 'content_block_stop':
        return this.stopBlock(e.index);
      case 'message_delta':
        this.stopReason = e.delta.stop_reason ?? this.stopReason;
        this.refusalCategory = e.delta.stop_details?.category ?? this.refusalCategory;
        this.deltaUsage(e.usage);
        return [];
      case 'message_stop':
        return this.finish();
    }
  }

  /** Recorded-bytes path (WireAdapter.decode): SSE → JSON → `event()`. */
  bytes(chunk: Uint8Array, final = false): ByteOutcome {
    const events: ModelEvent[] = [];
    for (const payload of this.sse.feed(chunk, final)) {
      const err = parseJsonAt(StreamError, payload, 'model-output');
      if (err.ok) return { kind: 'upstream-error', events, errorType: err.value.error.type };
      const known = parseJsonAt(KnownEvent, payload, 'model-output');
      if (!known.ok || known.value.type === 'ping') continue;
      events.push(...this.event(rawEvent(known.value)));
    }
    return { kind: 'events', events };
  }

  private start(m: Anthropic.Messages.Message): ModelEvent[] {
    const u = m.usage;
    this.usage = {
      input: u.input_tokens,
      output: u.output_tokens,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
    };
    return [{ type: 'start', modelKey: this.model.modelKey, providerModelId: m.model }];
  }

  /** message_delta usage is cumulative; null fields keep the message_start value. */
  private deltaUsage(u: Anthropic.Messages.MessageDeltaUsage): void {
    this.usage = {
      input: u.input_tokens ?? this.usage.input,
      output: u.output_tokens,
      cacheRead: u.cache_read_input_tokens ?? this.usage.cacheRead,
      cacheWrite: u.cache_creation_input_tokens ?? this.usage.cacheWrite,
    };
  }

  private text(t: string): ModelEvent[] {
    if (t === '') return [];
    this.textSeen = true;
    return [{ type: 'text_delta', text: t }];
  }

  private startBlock(e: Anthropic.Messages.RawContentBlockStartEvent): ModelEvent[] {
    const b = e.content_block;
    if (b.type === 'text') {
      this.blocks.set(e.index, { kind: 'text' });
      return this.text(b.text);
    }
    if (b.type === 'tool_use') {
      this.blocks.set(e.index, { kind: 'tool', id: b.id, args: [] });
      return [{ type: 'tool_call_start', id: b.id, name: b.name }];
    }
    if (b.type === 'thinking')
      this.blocks.set(e.index, { kind: 'thinking', text: [b.thinking], sig: [b.signature] });
    else if (b.type === 'redacted_thinking') this.blocks.set(e.index, { kind: 'redacted', data: b.data });
    else this.blocks.set(e.index, { kind: 'other' });
    return [];
  }

  private delta(e: Anthropic.Messages.RawContentBlockDeltaEvent): ModelEvent[] {
    const open = this.blocks.get(e.index);
    const d = e.delta;
    if (d.type === 'text_delta') return this.text(d.text);
    if (d.type === 'input_json_delta') return open?.kind === 'tool' ? toolDelta(open, d.partial_json) : [];
    if (open?.kind === 'thinking') thinkingDelta(open, d);
    return [];
  }

  private stopBlock(index: number): ModelEvent[] {
    const open = this.blocks.get(index);
    this.blocks.delete(index);
    const reasoning = (opaque: unknown): ModelEvent => ({
      type: 'reasoning_block',
      part: { type: 'reasoning', provider: ANTHROPIC, modelKey: this.model.modelKey, opaque },
    });
    switch (open?.kind) {
      case 'tool':
        return [{ type: 'tool_call_end', id: open.id, args: parseArgs(open.args.join('')) }];
      case 'thinking':
        return [reasoning({ type: 'thinking', thinking: open.text.join(''), signature: open.sig.join('') })];
      case 'redacted':
        return [reasoning({ type: 'redacted_thinking', data: open.data })];
      case 'text':
      case 'other':
      case undefined:
        return [];
    }
  }

  private finish(): ModelEvent[] {
    if (this.finished) return [];
    this.finished = true;
    const reason = this.stopReason === null ? 'other' : FINISH[this.stopReason];
    const servedBy = { modelKey: this.model.modelKey, serverFallback: false };
    const fin: ModelEvent =
      reason === 'refusal'
        ? { type: 'finish', reason, refusal: { category: this.refusalCategory }, servedBy }
        : { type: 'finish', reason, servedBy };
    return [usageEvent(this.usage, this.model.caps), fin];
  }
}
