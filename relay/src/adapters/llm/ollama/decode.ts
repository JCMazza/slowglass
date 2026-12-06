/**
 * Ollama stream decoding (pure half of the wire adapter): OpenAI-compatible chat.completion.chunk SSE
 * bytes in, normalized ModelEvents out. Incremental; tool-call argument fragments are pushed to an array
 * and parsed once at the end (O(A), 06 §4.3). Reasoning text (`delta.reasoning`) is never surfaced.
 */
import * as z from 'zod';
import type { FinishReason } from '@slowglass/contracts';
import { parseJsonAt, type ModelEvent, type ProviderModel } from '@slowglass/core';
import { parseArgs, SseLines, usageEvent } from '../_shared/index';

const ToolCallDelta = z.looseObject({
  index: z.int().nonnegative().default(0),
  id: z.string().nullish(),
  function: z.looseObject({ name: z.string().nullish(), arguments: z.string().nullish() }).nullish(),
});
const Chunk = z.looseObject({
  choices: z
    .array(
      z.looseObject({
        delta: z
          .looseObject({ content: z.string().nullish(), tool_calls: z.array(ToolCallDelta).nullish() })
          .nullish(),
        finish_reason: z.string().nullish(),
      }),
    )
    .default([]),
  usage: z
    .looseObject({ prompt_tokens: z.int().nonnegative(), completion_tokens: z.int().nonnegative() })
    .nullish(),
});
type ToolCallDelta = z.infer<typeof ToolCallDelta>;

interface OpenTool {
  readonly id: string;
  readonly name: string;
  readonly args: string[];
}

/** Thrown-free outcome of one chunk: events, or a protocol error the provider maps to a code. */
export interface DecodeOutcome {
  readonly events: readonly ModelEvent[];
  readonly protocolError: boolean;
}

const FINISH: Readonly<Record<string, FinishReason>> = {
  stop: 'stop',
  length: 'length',
  tool_calls: 'tool_calls',
  content_filter: 'content_filter',
};

const toolArgs = (open: OpenTool, fragment: string): ModelEvent[] => {
  if (fragment === '') return [];
  open.args.push(fragment);
  return [{ type: 'tool_call_delta', id: open.id, argsFragment: fragment }];
};

/** One decoder per stream. @complexity time O(bytes) space O(open tool args) */
export class OllamaDecoder {
  private readonly model: ProviderModel;
  private readonly sse = new SseLines();
  private readonly tools = new Map<number, OpenTool>();
  private started = false;
  private finished = false;
  private textSeen = false;
  private finishReason: string | null = null;
  private usage = { input: 0, output: 0 };

  constructor(model: ProviderModel) {
    this.model = model;
  }

  get done(): boolean {
    return this.finished;
  }

  /** True once any text reached the caller (errors after this are mid-stream). */
  get sawText(): boolean {
    return this.textSeen;
  }

  /**
   * Feeds raw bytes. `[DONE]` closes the stream (tool ends, usage, finish). A payload that is not a valid
   * chunk is a protocol error (mapped to OutputInvalid / StreamDropped by the provider).
   */
  feed(chunk: Uint8Array, final = false): DecodeOutcome {
    const events: ModelEvent[] = [];
    for (const payload of this.sse.feed(chunk, final)) {
      if (this.finished) break;
      if (payload.trim() === '[DONE]') {
        events.push(...this.finish());
        continue;
      }
      const parsed = parseJsonAt(Chunk, payload, 'model-output');
      if (!parsed.ok) return { events, protocolError: true };
      events.push(...this.chunk(parsed.value));
    }
    return { events, protocolError: false };
  }

  /** Terminal events: close open tool calls (one JSON parse each), then usage, then finish. Idempotent. */
  finish(): readonly ModelEvent[] {
    if (this.finished) return [];
    this.finished = true;
    const out = this.startOnce();
    for (const t of this.tools.values()) {
      out.push({ type: 'tool_call_end', id: t.id, args: parseArgs(t.args.join('')) });
    }
    out.push(usageEvent({ ...this.usage, cacheRead: 0, cacheWrite: 0 }, this.model.caps));
    const reason = this.tools.size > 0 ? 'tool_calls' : (FINISH[this.finishReason ?? 'stop'] ?? 'other');
    out.push({ type: 'finish', reason, servedBy: { modelKey: this.model.modelKey, serverFallback: false } });
    return out;
  }

  private startOnce(): ModelEvent[] {
    if (this.started) return [];
    this.started = true;
    return [{ type: 'start', modelKey: this.model.modelKey, providerModelId: this.model.providerModelId }];
  }

  private chunk(c: z.infer<typeof Chunk>): ModelEvent[] {
    const out = this.startOnce();
    for (const choice of c.choices) out.push(...this.choice(choice));
    if (c.usage !== null && c.usage !== undefined) {
      this.usage = { input: c.usage.prompt_tokens, output: c.usage.completion_tokens };
    }
    return out;
  }

  private choice(choice: z.infer<typeof Chunk>['choices'][number]): ModelEvent[] {
    const out: ModelEvent[] = [];
    const text = choice.delta?.content ?? '';
    if (text !== '') {
      this.textSeen = true;
      out.push({ type: 'text_delta', text });
    }
    for (const d of choice.delta?.tool_calls ?? []) out.push(...this.tool(d));
    this.finishReason = choice.finish_reason ?? this.finishReason;
    return out;
  }

  private tool(d: ToolCallDelta): ModelEvent[] {
    const open = this.tools.get(d.index);
    if (open !== undefined) return toolArgs(open, d.function?.arguments ?? '');
    const opened = { id: d.id ?? `call_${String(d.index)}`, name: d.function?.name ?? '', args: [] };
    this.tools.set(d.index, opened);
    return [
      { type: 'tool_call_start', id: opened.id, name: opened.name },
      ...toolArgs(opened, d.function?.arguments ?? ''),
    ];
  }
}
