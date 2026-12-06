/**
 * Ollama OpenAI-compatible streams captured from a local `ollama serve` (0.40.21, qwen3.5:4b, temperature 0)
 * on 2026-12-06. Real network bytes from the free local model; no paid API involved.
 */
export const RECORDED_TEXT =
  'data: {"id":"chatcmpl-TR2DW3JEKD75L7XJBYWP223M5E","object":"chat.completion.chunk","created":1796595175,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{"role":"assistant","content":"Hello"},"finish_reason":null}]}\n\ndata: {"id":"chatcmpl-TR2DW3JEKD75L7XJBYWP223M5E","object":"chat.completion.chunk","created":1796595175,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{"content":","},"finish_reason":null}]}\n\ndata: {"id":"chatcmpl-TR2DW3JEKD75L7XJBYWP223M5E","object":"chat.completion.chunk","created":1796595175,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{"content":" green"},"finish_reason":null}]}\n\ndata: {"id":"chatcmpl-TR2DW3JEKD75L7XJBYWP223M5E","object":"chat.completion.chunk","created":1796595175,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{"content":" fern"},"finish_reason":null}]}\n\ndata: {"id":"chatcmpl-TR2DW3JEKD75L7XJBYWP223M5E","object":"chat.completion.chunk","created":1796595175,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{"content":" friend"},"finish_reason":null}]}\n\ndata: {"id":"chatcmpl-TR2DW3JEKD75L7XJBYWP223M5E","object":"chat.completion.chunk","created":1796595175,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{"content":"."},"finish_reason":null}]}\n\ndata: {"id":"chatcmpl-TR2DW3JEKD75L7XJBYWP223M5E","object":"chat.completion.chunk","created":1796595175,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: {"id":"chatcmpl-TR2DW3JEKD75L7XJBYWP223M5E","object":"chat.completion.chunk","created":1796595175,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[],"usage":{"prompt_tokens":30,"prompt_tokens_details":{"cached_tokens":0},"completion_tokens":7,"total_tokens":37},"timings":{"prompt_n":30,"prompt_ms":278,"prompt_per_token_ms":9.266666666666667,"prompt_per_second":107.9136690647482,"predicted_n":7,"predicted_ms":87,"predicted_per_token_ms":12.428571428571429,"predicted_per_second":80.45977011494253}}\n\ndata: [DONE]\n\n';

export const RECORDED_TOOL =
  'data: {"id":"chatcmpl-RPGOUA4IPIV27JKX67IGMEONJM","object":"chat.completion.chunk","created":1796595176,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{"role":"assistant","content":"","tool_calls":[{"id":"call_0ejhkzfo","index":0,"type":"function","function":{"name":"note_add","arguments":"{\\"text\\":\\"I like ginger tea.\\"}"}}]},"finish_reason":null}]}\n\ndata: {"id":"chatcmpl-RPGOUA4IPIV27JKX67IGMEONJM","object":"chat.completion.chunk","created":1796595176,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}\n\ndata: {"id":"chatcmpl-RPGOUA4IPIV27JKX67IGMEONJM","object":"chat.completion.chunk","created":1796595176,"model":"qwen3.5:4b","system_fingerprint":"fp_ollama","choices":[],"usage":{"prompt_tokens":278,"prompt_tokens_details":{"cached_tokens":0},"completion_tokens":30,"total_tokens":308},"timings":{"prompt_n":278,"prompt_ms":88,"prompt_per_token_ms":0.31654676258992803,"prompt_per_second":3159.090909090909,"predicted_n":30,"predicted_ms":447,"predicted_per_token_ms":14.9,"predicted_per_second":67.11409395973155}}\n\ndata: [DONE]\n\n';

/** A response streaming `body` in small, misaligned chunks; `cutAfter` errors the stream after N bytes. */
export function chunkedResponse(
  body: string,
  opts: { chunk?: number; cutAfter?: number; status?: number } = {},
): Response {
  const all = new TextEncoder().encode(body);
  const bytes = opts.cutAfter === undefined ? all : all.slice(0, opts.cutAfter);
  const size = opts.chunk ?? 11;
  let at = 0;
  // pull-based: controller.error() discards queued chunks, so the cut must come after they are read.
  const stream = new ReadableStream<Uint8Array>({
    pull(c) {
      if (at < bytes.length) {
        c.enqueue(bytes.slice(at, at + size));
        at += size;
      } else if (opts.cutAfter === undefined) c.close();
      else c.error(new TypeError('network connection lost'));
    },
  });
  return new Response(stream, {
    status: opts.status ?? 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}
