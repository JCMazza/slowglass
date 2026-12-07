/**
 * Anthropic request encoding (pure half of the wire adapter; 06 §4.3, §5.6). Cache layout, in prefix order:
 *   tools (sorted, strict) → system = frozen persona (breakpoint 1, ttl 1h) → first user message opens with
 *   the per-user stable block ('session' segments; breakpoint 2, 5m) → replayed history → new turn →
 *   relay-rendered operator notes / tool-choice instruction / continuation as mid-conversation system
 *   messages (volatile, after the last breakpoint) + top-level automatic caching for the growing tail.
 * Sampling is dropped (caps.sampling false on Claude 5.5), forced tool choice maps to auto + instruction
 * (forced choice → 400 on 5.5), thinking is omitted (adaptive by default) and effort goes to output_config.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { Message, Part } from '@slowglass/contracts';
import type { ModelRequest, ProviderModel, SystemSegment } from '@slowglass/core';
import { mapToolChoice, tailInstructions } from '../_shared/index';

type Params = Anthropic.Messages.MessageCreateParamsStreaming;
type Block = Anthropic.Messages.ContentBlockParam;
type TextBlock = Anthropic.Messages.TextBlockParam;

const textOnly = (parts: readonly Part[]): TextBlock[] =>
  parts.flatMap((p): TextBlock[] => {
    if (p.type === 'text') return [{ type: 'text', text: p.text }];
    if (p.type === 'image_ref') return [{ type: 'text', text: `[photo: ${p.caption}]` }];
    return [];
  });

/** Reasoning blocks are replayed verbatim to the same model only (06 §4.2); others are dropped. */
function reasoningBlock(p: Extract<Part, { type: 'reasoning' }>, model: ProviderModel): Block[] {
  if (p.modelKey !== model.modelKey || typeof p.opaque !== 'object' || p.opaque === null) return [];
  const o: Record<string, unknown> = { ...p.opaque };
  if (o['type'] === 'thinking' && typeof o['thinking'] === 'string' && typeof o['signature'] === 'string')
    return [{ type: 'thinking', thinking: o['thinking'], signature: o['signature'] }];
  if (o['type'] === 'redacted_thinking' && typeof o['data'] === 'string')
    return [{ type: 'redacted_thinking', data: o['data'] }];
  return [];
}

function block(p: Part, model: ProviderModel): Block[] {
  switch (p.type) {
    case 'text':
    case 'image_ref':
      return textOnly([p]);
    case 'image':
      return [{ type: 'image', source: { type: 'base64', media_type: p.mediaType, data: p.dataB64 } }];
    case 'tool_call':
      return [{ type: 'tool_use', id: p.id, name: p.name, input: p.args ?? {} }];
    case 'tool_result':
      return [
        { type: 'tool_result', tool_use_id: p.callId, content: textOnly(p.content), is_error: p.isError },
      ];
    case 'reasoning':
      return reasoningBlock(p, model);
    default:
      return [];
  }
}

function messages(req: ModelRequest, model: ProviderModel): Anthropic.Messages.MessageParam[] {
  const stable = req.system.filter((s) => s.stability === 'session').map((s) => s.text);
  // The first USER message, which is not always messages[0]: a history can open with a letter from Hollis.
  const firstUser = req.messages.findIndex((m) => m.role === 'user');
  const out = req.messages.map((m: Message, i): Anthropic.Messages.MessageParam => {
    const content = m.parts.flatMap((p) => block(p, model));
    if (i !== firstUser || stable.length === 0) return { role: m.role, content };
    // Breakpoint 2: the per-user stable block, rendered once, cached for 5 minutes.
    const head: TextBlock = { type: 'text', text: stable.join('\n\n'), cache_control: { type: 'ephemeral' } };
    return { role: 'user', content: [head, ...content] };
  });
  const tail = tailInstructions(req, model.caps);
  if (tail.length > 0 && model.caps.midConversationSystem)
    out.push({ role: 'system', content: tail.join('\n\n') });
  return out;
}

function system(req: ModelRequest, persona: readonly SystemSegment[], model: ProviderModel): TextBlock[] {
  const frozen = [...persona, ...req.system.filter((s) => s.stability === 'frozen')];
  const out: TextBlock[] = frozen.map((s, i) =>
    i === frozen.length - 1
      ? { type: 'text', text: s.text, cache_control: { type: 'ephemeral', ttl: '1h' } } // breakpoint 1
      : { type: 'text', text: s.text },
  );
  const turn = req.system.filter((s) => s.stability === 'turn').map((s) => s.text);
  const tail = model.caps.midConversationSystem ? [] : tailInstructions(req, model.caps);
  for (const t of [...turn, ...tail]) out.push({ type: 'text', text: t });
  return out;
}

function tools(req: ModelRequest): Pick<Params, 'tools' | 'tool_choice'> {
  if (req.tools === undefined || req.tools.length === 0) return {};
  const sorted = [...req.tools].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    tools: sorted.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: { type: 'object', ...t.inputSchema },
      strict: t.strict,
    })),
  };
}

function toolChoice(req: ModelRequest, model: ProviderModel): Pick<Params, 'tool_choice'> {
  if (req.tools === undefined || req.tools.length === 0 || req.toolChoice === undefined) return {};
  const m = mapToolChoice(req.toolChoice, model.caps).toolChoice;
  if (m === 'none') return { tool_choice: { type: 'none' } };
  if (m === 'auto') return { tool_choice: { type: 'auto' } };
  return { tool_choice: m === 'required' ? { type: 'any' } : { type: 'tool', name: m.name } };
}

function outputConfig(req: ModelRequest): Pick<Params, 'output_config'> {
  const format =
    req.output?.type === 'json'
      ? { format: { type: 'json_schema' as const, schema: { ...req.output.schema } } }
      : {};
  const effort = req.effort === undefined ? {} : { effort: req.effort };
  return req.effort === undefined && req.output?.type !== 'json'
    ? {}
    : { output_config: { ...effort, ...format } };
}

/** @complexity time O(request) space O(request) */
export function encodeAnthropic(
  req: ModelRequest,
  persona: readonly SystemSegment[],
  model: ProviderModel,
): Params {
  return {
    model: model.providerModelId,
    max_tokens: Math.min(req.maxOutputTokens, model.caps.maxOutputTokens),
    system: system(req, persona, model),
    messages: messages(req, model),
    cache_control: { type: 'ephemeral' },
    stream: true,
    ...tools(req),
    ...toolChoice(req, model),
    ...outputConfig(req),
  };
}
