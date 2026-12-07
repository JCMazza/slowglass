/**
 * Anthropic Messages streaming goldens, written to the documented SSE wire format (event + data lines).
 * NOT network captures: no paid call is made before the founder says "ready". W3 replaces them with
 * real recordings against the dev workspace, and the conformance kit must stay green on both.
 */
const ev = (type: string, data: Record<string, unknown>): string =>
  `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;

const start = (model = 'claude-haiku-5-5', cacheRead = 900): string =>
  ev('message_start', {
    message: {
      id: 'msg_golden',
      type: 'message',
      role: 'assistant',
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: {
        input_tokens: 40,
        output_tokens: 1,
        cache_read_input_tokens: cacheRead,
        cache_creation_input_tokens: 0,
      },
    },
  });

const text = (index: number, chunks: readonly string[]): string =>
  ev('content_block_start', { index, content_block: { type: 'text', text: '' } }) +
  chunks.map((t) => ev('content_block_delta', { index, delta: { type: 'text_delta', text: t } })).join('') +
  ev('content_block_stop', { index });

const end = (stop: string, outTokens: number, stopDetails: unknown = null): string =>
  ev('message_delta', {
    delta: { stop_reason: stop, stop_sequence: null, stop_details: stopDetails, container: null },
    usage: { output_tokens: outTokens },
  }) + ev('message_stop', {});

export const GOLDEN_TEXT =
  start() + ev('ping', {}) + text(0, ['The fern ', 'is putting out ', 'a new frond.']) + end('end_turn', 12);

export const GOLDEN_THINKING_TOOL =
  start('claude-sonnet-5-5', 0) +
  ev('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }) +
  ev('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: '' } }) +
  ev('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'c2lnLWdvbGRlbg' } }) +
  ev('content_block_stop', { index: 0 }) +
  text(1, ['Noted.']) +
  ev('content_block_start', {
    index: 2,
    content_block: { type: 'tool_use', id: 'toolu_01', name: 'note_add', input: {} },
  }) +
  ev('content_block_delta', { index: 2, delta: { type: 'input_json_delta', partial_json: '' } }) +
  ev('content_block_delta', {
    index: 2,
    delta: { type: 'input_json_delta', partial_json: '{"text": "gin' },
  }) +
  ev('content_block_delta', { index: 2, delta: { type: 'input_json_delta', partial_json: 'ger tea"}' } }) +
  ev('content_block_stop', { index: 2 }) +
  end('tool_use', 30);

export const GOLDEN_REFUSAL =
  start() + end('refusal', 0, { type: 'refusal', category: 'cyber', explanation: null });

/** Overloaded after the first token: an SSE `error` event mid-stream. */
export const GOLDEN_MIDSTREAM_529 =
  start() +
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) +
  ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'The fern by the ' } }) +
  ev('error', { error: { type: 'overloaded_error', message: 'Overloaded' } });

/** Cut off by max_tokens: finish 'length' (the router owns the one continuation turn, 06 §5.5). */
export const GOLDEN_MAX_TOKENS =
  start() + text(0, ['The fern is putting out a new frond, and the ']) + end('max_tokens', 2048);

/** message_delta carries cumulative usage, including cache reads and writes (current Messages API). */
export const GOLDEN_CUMULATIVE_USAGE =
  start('claude-haiku-5-5', 0) +
  text(0, ['Noted.']) +
  ev('message_delta', {
    delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null, container: null },
    usage: {
      input_tokens: 41,
      output_tokens: 3,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 1200,
    },
  }) +
  ev('message_stop', {});

/** The first part of a golden only: the connection ends before `message_stop`. */
export const truncated = (golden: string, beforeMarker: string): string =>
  golden.slice(0, golden.indexOf(beforeMarker));

/** A Response whose body errors (connection reset) after `prefix` has been delivered. */
export function droppedResponse(prefix: string): Response {
  const bytes = new TextEncoder().encode(prefix);
  const sent = { done: bytes.length === 0 };
  // Erroring drops queued chunks, so the prefix is delivered on one pull and the error on the next.
  const stream = new ReadableStream<Uint8Array>({
    pull(c) {
      if (sent.done) c.error(new TypeError('network connection was lost'));
      else c.enqueue(bytes);
      sent.done = true;
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
}

/** A Response streaming `body` in small, misaligned chunks (exercises the incremental decoders). */
export function sseResponse(body: string, chunk = 7): Response {
  const bytes = new TextEncoder().encode(body);
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += chunk) c.enqueue(bytes.slice(i, i + chunk));
      c.close();
    },
  });
  return new Response(stream, {
    headers: { 'content-type': 'text/event-stream', 'request-id': 'req_golden' },
  });
}

export function errorResponse(
  status: number,
  type: string,
  opts: { errorCode?: string; retryAfter?: string } = {},
): Response {
  const details = opts.errorCode === undefined ? {} : { details: { error_code: opts.errorCode } };
  return new Response(JSON.stringify({ type: 'error', error: { type, message: 'golden', ...details } }), {
    status,
    headers: {
      'content-type': 'application/json',
      ...(opts.retryAfter === undefined ? {} : { 'retry-after': opts.retryAfter }),
    },
  });
}
