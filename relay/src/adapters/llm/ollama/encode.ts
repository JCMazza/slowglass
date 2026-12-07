/**
 * Ollama request encoding (pure half of the wire adapter; unit-tested without network). Ollama's OpenAI-compatible endpoint
 * (/v1/chat/completions) supports stream_options.include_usage, tools and reasoning_effort, but not
 * tool_choice [V https://github.com/ollama/ollama/blob/main/docs/api/openai-compatibility.mdx], so forced
 * tool choice is mapped to an instruction (06 §4.3 quirks). Thinking is off by default for chat latency.
 */
import type { Message, Part } from '@slowglass/contracts';
import type { ModelRequest, ProviderModel, SystemSegment } from '@slowglass/core';
import { tailInstructions } from '../_shared/index';

type ChatMessage =
  | { readonly role: 'system' | 'user' | 'assistant'; readonly content: string | readonly ContentPart[] }
  | { readonly role: 'assistant'; readonly content: string; readonly tool_calls: readonly ToolCallOut[] }
  | { readonly role: 'tool'; readonly tool_call_id: string; readonly content: string };
type ContentPart =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'image_url'; readonly image_url: { readonly url: string } };
interface ToolCallOut {
  readonly id: string;
  readonly type: 'function';
  readonly function: { readonly name: string; readonly arguments: string };
}

export interface OllamaRequest {
  readonly model: string;
  readonly messages: readonly ChatMessage[];
  readonly stream: true;
  readonly stream_options: { readonly include_usage: true };
  readonly max_tokens: number;
  readonly reasoning_effort: 'none' | 'low' | 'medium' | 'high';
  readonly temperature?: number;
  readonly top_p?: number;
  readonly tools?: readonly unknown[];
  readonly response_format?: unknown;
}

const partText = (p: Part): string => {
  if (p.type === 'text') return p.text;
  if (p.type === 'image_ref') return `[photo: ${p.caption}]`;
  return '';
};

function userContent(m: Message): string | readonly ContentPart[] {
  if (!m.parts.some((p) => p.type === 'image')) return m.parts.map(partText).join('');
  return m.parts.map((p): ContentPart =>
    p.type === 'image'
      ? { type: 'image_url', image_url: { url: `data:${p.mediaType};base64,${p.dataB64}` } }
      : { type: 'text', text: partText(p) },
  );
}

function toChat(m: Message): readonly ChatMessage[] {
  const results = m.parts.flatMap((p) =>
    p.type === 'tool_result'
      ? [{ role: 'tool' as const, tool_call_id: p.callId, content: p.content.map(partText).join('') }]
      : [],
  );
  if (m.role === 'user') return [...results, { role: 'user', content: userContent(m) }];
  const calls = m.parts.flatMap((p): ToolCallOut[] =>
    p.type === 'tool_call'
      ? [{ id: p.id, type: 'function', function: { name: p.name, arguments: JSON.stringify(p.args ?? {}) } }]
      : [],
  );
  const content = m.parts.map(partText).join('');
  return calls.length > 0
    ? [{ role: 'assistant', content, tool_calls: calls }]
    : [{ role: 'assistant', content }];
}

/**
 * One system message (generic OpenAI-compatible profile, 06 §4.4): persona and relay-authored segments, then
 * the tail. The per-user `session` block is device data and never goes here (SG-RELAY-021).
 */
function systemText(req: ModelRequest, persona: readonly SystemSegment[], model: ProviderModel): string {
  return [...persona, ...req.system.filter((s) => s.stability !== 'session')]
    .map((s) => s.text)
    .concat(tailInstructions(req, model.caps))
    .filter((s) => s !== '')
    .join('\n\n');
}

/** The per-user block opens the first user message, as in the Anthropic layout (06 §5.6). */
function withUserBlock(req: ModelRequest, chat: readonly ChatMessage[]): readonly ChatMessage[] {
  const head = req.system
    .filter((s) => s.stability === 'session')
    .map((s) => s.text)
    .join('\n\n');
  // The first USER message, which is not always chat[0]: a history can open with a letter from Hollis.
  const at = chat.findIndex((m) => m.role === 'user');
  const first = chat[at];
  if (head === '' || first?.role !== 'user') return chat;
  const content: string | readonly ContentPart[] =
    typeof first.content === 'string'
      ? `${head}\n\n${first.content}`
      : [{ type: 'text', text: head }, ...first.content];
  return [...chat.slice(0, at), { role: 'user', content }, ...chat.slice(at + 1)];
}

/** @complexity time O(request) space O(request) */
export function encodeOllama(
  req: ModelRequest,
  persona: readonly SystemSegment[],
  model: ProviderModel,
): OllamaRequest {
  const system = systemText(req, persona, model);
  const sampling = model.caps.sampling ? (req.sampling ?? {}) : {};
  return {
    model: model.providerModelId,
    messages: [
      ...(system === '' ? [] : [{ role: 'system' as const, content: system }]),
      ...withUserBlock(req, req.messages.flatMap(toChat)),
    ],
    stream: true,
    stream_options: { include_usage: true },
    max_tokens: Math.min(req.maxOutputTokens, model.caps.maxOutputTokens),
    reasoning_effort: 'none',
    ...(sampling.temperature === undefined ? {} : { temperature: sampling.temperature }),
    ...(sampling.topP === undefined ? {} : { top_p: sampling.topP }),
    ...(req.tools === undefined || req.tools.length === 0
      ? {}
      : {
          tools: [...req.tools]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((t) => ({
              type: 'function',
              function: { name: t.name, description: t.description, parameters: t.inputSchema },
            })),
        }),
    ...(req.output?.type === 'json'
      ? {
          response_format: {
            type: 'json_schema',
            json_schema: { name: req.output.name, schema: req.output.schema },
          },
        }
      : {}),
  };
}
