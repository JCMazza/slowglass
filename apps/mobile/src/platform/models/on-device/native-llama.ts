/**
 * The real NativeLlm: llama.cpp through llama.rn (MIT). The ONLY file that imports llama.rn; the
 * composition root loads it lazily (`() => import('./native-llama').then((m) => m.llamaRn)`), so app
 * start-up and unit tests never load the native library. Not unit-tested: it is a thin mapping, covered by
 * the device smoke test in docs/research/08-on-device-llm.md §7.
 * - `response_format: json_schema` (strict) is turned into a GBNF grammar by llama.cpp, so a StrictReply
 *   always parses (the strict Guard profile still checks what it says).
 * - Thinking is off: small models get one short pass, and reasoning text must never reach the person.
 * - Stop is sticky: llama.rn formats the chat and builds the grammar before the native completion starts,
 *   and a `stopCompletion()` in that window is lost, so a stop requested early is re-sent on the first token.
 */
import { initLlama, type LlamaContext } from 'llama.rn';
import type { CompletionInput, LoadOptions, NativeCompletion, NativeLlm, NativeSession } from './engine';

function session(ctx: LlamaContext): NativeSession {
  const st = { stopRequested: false };
  // read through a function: TypeScript cannot see the callback and stop() flipping the flag mid-await
  const stopRequested = (): boolean => st.stopRequested;
  const stopNative = async (): Promise<void> => {
    // stopCompletion is a JSI call that may return synchronously; await normalizes it to a promise
    await ctx.stopCompletion();
  };
  return {
    async complete(input: CompletionInput, onToken: (text: string) => void): Promise<NativeCompletion> {
      st.stopRequested = false;
      const r = await ctx.completion(
        {
          messages: input.messages.map((m) => ({ role: m.role, content: m.content })),
          n_predict: input.maxTokens,
          temperature: input.temperature,
          enable_thinking: false,
          ...(input.jsonSchema === undefined
            ? {}
            : {
                response_format: {
                  type: 'json_schema' as const,
                  json_schema: { strict: true, schema: input.jsonSchema },
                },
              }),
        },
        (data) => {
          if (stopRequested()) {
            stopNative().catch(() => undefined);
            return;
          }
          onToken(data.token);
        },
      );
      const cut = r.stopped_limit > 0 || r.context_full;
      const stoppedBy = r.interrupted || stopRequested() ? 'stopped' : cut ? 'length' : 'eos';
      return { promptTokens: r.tokens_evaluated, outputTokens: r.tokens_predicted, stoppedBy };
    },
    async stop(): Promise<void> {
      st.stopRequested = true;
      await stopNative();
    },
    async release(): Promise<void> {
      await ctx.release();
    },
  };
}

export const llamaRn: NativeLlm = {
  async load(opts: LoadOptions): Promise<NativeSession> {
    const ctx = await initLlama({
      model: opts.modelPath,
      n_ctx: opts.contextTokens,
      n_gpu_layers: opts.gpuLayers,
    });
    return session(ctx);
  },
};
