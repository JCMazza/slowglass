/**
 * The native seam of the on-device adapter: the few calls a local LLM runtime must offer. The real
 * binding (native-llama.ts, llama.rn) and the test fake (testing/fake-native.ts) both implement it, so the
 * provider, the download manager and the device check are tested without any native code.
 * Shapes follow llama.cpp's chat-completion surface (messages in, tokens out through a callback, a stop
 * call that ends the running completion, an explicit release that frees the weights).
 */

/** One chat turn in the runtime's own template (the runtime applies the model's chat template). */
export interface ChatTurn {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

export interface LoadOptions {
  /** Absolute path of the verified GGUF file. */
  readonly modelPath: string;
  readonly contextTokens: number;
  /** Layers to offload to the GPU; 0 = CPU only. The binding may ignore it where no GPU backend exists. */
  readonly gpuLayers: number;
}

export interface CompletionInput {
  readonly messages: readonly ChatTurn[];
  readonly maxTokens: number;
  readonly temperature: number;
  /** When set, decoding is constrained to this JSON schema (llama.cpp grammar), so replies always parse. */
  readonly jsonSchema?: Readonly<Record<string, unknown>>;
}

/** Why the runtime stopped generating. */
export type NativeStop = 'eos' | 'length' | 'stopped';

export interface NativeCompletion {
  readonly promptTokens: number;
  readonly outputTokens: number;
  readonly stoppedBy: NativeStop;
}

/** One loaded model. At most one completion runs at a time. */
export interface NativeSession {
  /** Resolves when generation ends (normally, by length, or after `stop()`); rejects on a native failure. */
  complete(input: CompletionInput, onToken: (text: string) => void): Promise<NativeCompletion>;
  /** Ends the running completion soon; its `complete` promise then resolves with stoppedBy 'stopped'. */
  stop(): Promise<void>;
  /** Frees the weights. The session is unusable afterwards. */
  release(): Promise<void>;
}

export interface NativeLlm {
  /** Loads the weights; rejects when the file is unreadable or the device runs out of memory. */
  load(opts: LoadOptions): Promise<NativeSession>;
}
