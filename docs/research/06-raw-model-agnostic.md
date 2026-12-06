# 06 (raw) — Model-agnostic LLM/VLM layer: survey, decision and TypeScript port design

Status: raw research for the orchestrator. Written 2026-12-06. Scope: founder requirement 4 (model-agnostic AI) with links to requirements 1 (local-first), 3 (free-first), 5 (rate limiting / fallback) and 6 (engineering quality).
Verification legend: **[V]** verified this session against a primary or official source (URL given). **[V-skill]** verified against the bundled `claude-api` skill (Anthropic's current API reference, cached 2026-11-03). **[3P]** taken from a third-party write-up and not checked against a primary source. **UNVERIFIED** means we haven't confirmed it; it must be spiked or checked before anyone relies on it.

Method note: the WebFetch tool failed for this whole session because of a model-access error. Primary pages were pulled as raw markdown with `curl` (ai-sdk.dev `.md` endpoints, raw GitHub, the npm registry, developers.cloudflare.com `index.md`) and grepped. Everything else came from web search.

---

## 0. TL;DR recommendation

1. **Own a thin port; borrow adapters.** Define one provider-neutral `ModelProvider` port in `packages/core/src/ports/model.ts`, written in pure TypeScript with zero runtime dependencies. Give it a normalized request, a normalized event stream, capability descriptors and a typed error taxonomy. Each provider gets one adapter folder, plus one config entry, one capability descriptor and a golden-stream fixture set. The router, fallback chain, retry policy, prompt formatting and eval gate all sit above the port and are ours.
2. **Claude adapter = the official `@anthropic-ai/sdk` (v1.17.0) only, running in the Cloudflare Worker relay.** It doesn't go through the Vercel AI SDK, LangChain or OpenRouter. This gives day-one access to prompt caching (`cache_control` with a 1h TTL), adaptive thinking plus `effort`, `stop_reason: "refusal"` plus `stop_details`, server-side `fallbacks`, mid-conversation system messages and betas. The SDK does not support React Native, so Claude can only be called from the relay. That is what we want anyway: no keys on the device.
3. **One generic "OpenAI-compatible" adapter** using the `openai` SDK with a `baseURL`. It covers vLLM and Ollama (self-hosted fine-tunes), OpenRouter, Groq/Together-style hosts, Cloudflare Workers AI's OpenAI-compatible endpoint, and the Gemini OpenAI-compatibility endpoint. Each host's quirks are handled by capability descriptors, not by code forks.
4. **One generic "AI SDK bridge" adapter for on-device models.** Callstack's `react-native-ai` (0.13.x, MIT) ships AI SDK v7 providers for Apple Foundation Models (`@react-native-ai/apple`), on-device Gemini Nano via ML Kit GenAI (`@react-native-ai/android`), llama.rn GGUF (`@react-native-ai/llama`) and Apple Core AI. Wrapping *any* AI SDK `LanguageModel` behind our port turns four engines into one adapter. AI SDK types never cross the adapter boundary, and lint enforces this.
5. **Rejected as the core abstraction:**
   - Vercel AI SDK as the whole layer: a major release about every 6 months (v5 → v6 Dec 2025 → v7 mid-2026), spec changes (one silently dropped image parts), and refusal collapsed into `content-filter`.
   - LiteLLM: Python, needs a container, can't run on Workers.
   - OpenRouter as the primary path: 5.5% credit fee, plus an extra health-data processor.
   - Mastra: agent framework, bundle bloat on Workers, inlines four AI SDK majors.
   - LangChain.js: heavy, no React Native support, provider features lag.
   OpenRouter stays available as a zero-code option through the OpenAI-compatible adapter for experiments only. It is never routed user health data by default.
6. **Model swaps are eval-gated by construction.** A route can point only at a `(modelRef, promptProfileVersion)` pair that has a passing entry in `evals/eval-lock.json`. CI fails otherwise, and remote config can only choose among locked pairs. Swapping models also triggers the **Same Friend Pledge**: a 14-day notice and a pinnable old version, because a new model is a new voice.

---

## 1. Requirements recap (what the layer must do)

| # | Requirement | Source |
|---|---|---|
| R1 | Never hard-wire Claude. Any LLM/VLM can be swapped in with one adapter plus one config entry | Founder req. 4 |
| R2 | Claude via the official Anthropic SDK in its adapter: prompt caching, adaptive thinking, tool use, `refusal` stop reason | Founder req. 4; PLAN "AI brain" |
| R3 | OpenAI-compatible, Gemini, on-device (Apple FM, Gemini Nano, llama.rn / ExecuTorch), self-hosted fine-tune (vLLM / Ollama) | Founder req. 4 |
| R4 | Vision: photo of a pen, injection site or meal | Founder req. 4 |
| R5 | Normalized streaming, tool-call and error events; capability descriptors; per-provider prompt formatting; router/strategy; fallback chains; eval-gated swaps | Founder req. 4 |
| R6 | Local-first, but no loss of smartness: every local-vs-cloud decision must show parity | Founder req. 1 |
| R7 | Free-first: no paid gateways or tools; pay-per-use LLM only | Founder req. 3 |
| R8 | Upstream 429/529 retry with jittered backoff, model fallback/degradation, "Hollis always finishes his thought" | Founder req. 5 |
| R9 | Typed errors / Result, error taxonomy, boundary try/catch, modularity enforced by lint, explicit complexity on hot paths | Founder req. 6 |
| R10 | Keep the existing SSE wire contract (`meta|mood|delta|safety|replace|quota|done|error`), resumable turns, idempotent `client_msg_id` | PLAN "AI brain" |

---

## 2. Survey of options

### 2.1 Vercel AI SDK (`ai` + `@ai-sdk/*`)

Facts:
- **Versions [V]:** npm registry, 2026-12-06: `ai` 7.1.1 (Apache-2.0, 8.6 MB unpacked), `@ai-sdk/anthropic` 4.0.115, `@ai-sdk/openai-compatible` 3.0.100, `@ai-sdk/google` 4.0.133, `@ai-sdk/provider` 4.0.40. v6 is still maintained on the `ai-v6` dist-tag. Source: https://registry.npmjs.org/ai/latest, https://www.npmjs.com/package/ai?activeTab=versions
- **Release cadence and spec churn [3P, consistent across sources]:**
  - v6 went stable around Dec 2025 with the LanguageModel V3 spec (https://v6.ai-sdk.dev/docs/announcing-ai-sdk-6-beta).
  - v7 became `latest` around late June 2026 with LanguageModel V4 (https://npmx.dev/package/ai/v/5.0.52, https://www.emendant.com/changes/npm/ai/7.0.0/).
  - V3 changed `finishReason` from a string to `{unified, raw}`. Providers that kept emitting a bare string broke multi-step tool loops silently (https://github.com/nkwib/toolroute/pull/11).
  - V4 changed `FilePart.data` to a tagged union. One maintainer reports that **every image and PDF attachment was silently dropped** after upgrading, with no throw (https://github.com/team-telnyx/ai-sdk-provider/pull/25, [3P]). @ai-sdk v4+ packages require Node ≥22 [3P].
- **Anthropic provider is very current [V]** (https://ai-sdk.dev/providers/ai-sdk-providers/anthropic, pulled as `.md`):
  - Supports `cacheControl: {type:'ephemeral', ttl:'1h'}` on messages, parts and tools; `thinking: {type:'adaptive', display}`; `effort` (`low`…`max`); `fallbacks: 'default' | [{model}]` (the beta header is added for you); mid-conversation system controls; `structuredOutputMode`.
  - It **maps `stop_reason: "refusal"` to `finishReason: 'content-filter'`**, with `rawFinishReason === 'refusal'` and details in `providerMetadata.anthropic.stopDetails`.
- **React Native [V]:**
  - The official Expo guide runs `streamText` on a *server* (Expo API route) and streams to the client with `expo/fetch` (Expo 52+) through `DefaultChatTransport` (https://ai-sdk.dev/docs/getting-started/expo).
  - Running `streamText` on the device needs polyfills (ReadableStream, TextEncoder/Decoder, structuredClone) [3P: https://expo-ai-kit.dev/guides/vercel-ai-sdk].
- **On-device ecosystem builds on AI SDK [V]:** `callstackincubator/ai` README says react-native-ai 0.12 maps to AI SDK v6, and **0.13+ maps to AI SDK v7** (https://github.com/callstackincubator/ai).

Assessment:
- **Pros:** the broadest provider coverage; the de-facto interface for on-device React Native engines; good Anthropic feature parity; Apache-2.0; free.
- **Cons:**
  - Lock-in to a spec that changes every major, sometimes silently (the image-drop example above is exactly our VLM use case).
  - Its normalization is lossy for us: `refusal` is a semantic event (it triggers the Sonnet escalation and the `replace` frame), not a content filter.
  - Its UI-message stream and `useChat` overlap with our own SSE contract, which already ships.
  - The founder explicitly wants the official Anthropic SDK in the Claude adapter.
- **Verdict:** use it **inside the on-device bridge adapter only**, pinned to one major, behind conformance tests. Don't use it as the port.

### 2.2 Official `@anthropic-ai/sdk`

- **[V]** v1.17.0 on npm. Supported runtimes: Node 20+, Deno ≥1.28, Bun, **Cloudflare Workers**, Vercel Edge, Nitro, and browsers only with `dangerouslyAllowBrowser`. **"React Native is not supported at this time."** Source: https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/README.md
- **Streaming modes [V]:**
  - `messages.stream()` returns a `MessageStream` that accumulates a snapshot `Message`, including a parsed `jsonSnapshot` for tool input on every `inputJson` delta.
  - `messages.create({stream:true})` returns a raw async iterable that "uses less memory … does not accumulate a message object". Source: https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/helpers.md
  - **Use the raw form in the relay.** We forward deltas and accumulate only what we need, in O(n).
- **Retries [V-skill]:**
  - The SDK retries retryable failures itself (`maxRetries` default 2, honors `retry-after`; 429 is `RateLimitError`, 529 is `OverloadedError`).
  - **An error during a stream is not retried.** It surfaces as a generic `APIError` with status 200 or unset, so branch on `.type` (e.g. `overloaded_error`). Source: claude-api skill `shared/error-codes.md`; live: https://platform.claude.com/docs/en/api/errors
  - Don't wrap the SDK in a second retry loop (that multiplies retries).
- **Features the adapter must expose** [V-skill] (claude-api skill `SKILL.md`, `shared/prompt-caching.md`, `shared/model-migration.md`):
  - **Prompt caching:**
    - Breakpoints via `cache_control` (5m, or `ttl:"1h"`), up to 4. Render order is tools → system → messages.
    - **Caches are model-scoped**, so a model switch or fallback loses the cache.
    - The minimum cacheable prefix is 512 tokens on Opus 5.5 / Sonnet 5.5 / Haiku 5.5.
    - 1h writes cost 2× and reads ~0.1× (0.05× on Opus/Sonnet 5.5).
  - **Mid-conversation `role:"system"` messages** (Opus 5.5, Sonnet 5.5, Haiku 5.5; no beta) let us inject operator text, such as the 3-hourly AI disclosure, without breaking the cache.
  - **Thinking:** adaptive on Haiku 5.5 by default, effort default `medium`. `budget_tokens` returns 400. On API version `2026-10-21`, any `temperature`/`top_p`/`top_k` returns 400 on every model. This is a concrete case where a capability descriptor (`sampling: false`) prevents a 400.
  - **Forced `tool_choice` (`any`/`tool`) returns 400 on Opus 5.5 and Sonnet 5.5.** Use `auto` + `strict:true`, or structured outputs. Capability flag: `tools.forcedChoice`.
  - **Refusals:**
    - HTTP 200 with `stop_reason:"refusal"` and `stop_details{category, explanation}`.
    - Server-side `fallbacks:"default"` (beta `server-side-fallback-2026-07-01`) exists for Sonnet 5.5 / Opus 5.5, but on Sonnet 5.5 it only retries the `cyber` and `frontier_llm` categories.
    - **Haiku 5.5 refusals have no server-side fallback**, so our router must escalate to Sonnet 5.5 (this matches the PLAN's escalate-only routing).
  - **Thinking-block binding:**
    - Opus 5.5 / Sonnet 5.5 / Haiku 5.5 thinking blocks are bound to model, conversation and account. A block a model can't read is dropped server-side, without a bill.
    - **Don't strip thinking blocks yourself, and don't edit history** (the history-editing check).
    - This matters for the port: reasoning parts are opaque, provider-tagged and append-only.
  - **Vision:** base64 or URL image blocks. Opus 4.7+ / Sonnet 5 class models accept up to 2576 px on the long edge, and cost scales with pixel area (~1 token per 28×28 patch). **Haiku 5.5's maximum image resolution is UNVERIFIED.** Read it from the Models API `capabilities` at build time.
  - **Models API** returns `max_input_tokens`, `max_tokens` and `capabilities` per model [V-skill]. A CI script can generate and validate the Anthropic capability descriptors from it, so they never drift.

### 2.3 LiteLLM

- **[3P, consistent]:** a Python SDK plus a self-hosted proxy (Docker/K8s, ~2 GB RAM recommended, Postgres for spend tracking). It has no official TypeScript SDK, and JS clients reach it over its OpenAI-compatible HTTP surface. It **cannot run on Cloudflare Workers.** Sources: https://futureagi.com/blog/what-is-litellm-2026/, https://nerdleveltech.com/litellm-proxy-production-llm-gateway-tutorial
- One source reports supply-chain compromises of LiteLLM on 2026-03-24 and 2026-10-21 (https://nerdleveltech.com/litellm-proxy-production-llm-gateway-tutorial). **UNVERIFIED**: we did not confirm this with a primary advisory, but it's a reason to be cautious either way.
- **Verdict:** rejected. It needs an always-on server (violates free-first and edge-only), adds a hop that sees health data, and is the wrong language.

### 2.4 OpenRouter

- **Pricing [3P, multiple sources agree]:**
  - Token prices pass through at list price.
  - A **5.5% fee on credit purchases** ($0.80 minimum; 5% for crypto; 8% on Business).
  - BYOK: the first $25k/month of inference is free, then 5%.
  - Sources: https://meetglow.ai/openrouter/pricing, https://www.maximem.ai/blog/openrouter-pricing-2026
- **Caching [V via search snippet of the official page]:** explicit per-block Anthropic `cache_control` breakpoints (with `ttl:"1h"`) pass through. OpenRouter uses "provider sticky routing" to keep cache hits, but a caller-set `provider.order` overrides stickiness. Source: https://openrouter.ai/docs/guides/best-practices/prompt-caching
- **Gaps:** we did not verify a zero-data-retention routing flag (`provider.zdr` / `data_collection: "deny"`). **UNVERIFIED.**
- **Verdict:**
  - Not the primary path. It adds a 5.5% cost, an extra processor of consumer health data (a privacy-policy, consent and WA MHMDA disclosure burden), and an abstraction over Anthropic features (`fallbacks` beta, mid-conversation system messages, `stop_details`) that we can't verify is lossless.
  - It is useful as an *eval-time* source of many candidate models through our OpenAI-compatible adapter (no code), and only ever with synthetic or eval data.

### 2.5 Mastra

- **[V via GitHub issues/PRs]:** a TS agent framework built on AI SDK.
  - `@mastra/core` 1.47 accepts AI SDK v7 (`LanguageModelV4`) models, and **inlines the v4, v5, v6 and v7 AI SDK generations into core**.
  - Its Cloudflare deployer has a history of exceeding Worker size limits (16.7 MB upload / 3.9 MB gzip, issue #14494; a +17 MB regression, #3309), and its source text alone consumed ~13 MiB of a 128 MB isolate.
  - Sources: https://github.com/mastra-ai/mastra/issues/14494, https://github.com/mastra-ai/mastra/pull/31189, https://github.com/mastra-ai/mastra/pull/31265, https://newreleases.io/project/github/mastra-ai/mastra/release/@mastra/core@1.47.0
- **Verdict:** rejected. It is an agent and workflow framework we don't need, it is heavy in a 128 MB isolate, and it adds a second layer of lock-in on top of AI SDK.

### 2.6 LangChain.js

- **[V via official reference page]:** supported environments are Node 20/22/24, Cloudflare Workers, Vercel/Next, Supabase Edge, Browser, Deno and Bun. **React Native is not listed.** `@langchain/anthropic` 1.6.5 wraps the Anthropic SDK. Sources: https://reference.langchain.com/javascript/langchain, https://www.npmjs.com/package/@langchain/anthropic
- **[3P]:** dynamic imports inside some integrations break once Wrangler bundles everything into a single script, and LangChain plus providers can add more than 10 MB (https://mecanik.dev/en/posts/cloudflare-workers-ai-agent/, https://markaicode.com/integrate/cloudflare-workers-with-langchain/).
- **Verdict:** rejected. It is heavy, has no on-device story, and every Anthropic feature gets a second wrapper.

### 2.7 Hand-rolled port + adapters (recommended)

- We already own the hard parts: the SSE wire contract, the safety router, memory-as-data placement, escalate-only routing and the eval gate. A provider SDK only has to do "one model turn, streamed".
- **Size estimate (UNVERIFIED, engineering estimate):**
  - Port types plus router/fallback/retry/breaker: ~800–1,200 LOC.
  - Anthropic adapter: ~350 LOC.
  - OpenAI-compatible adapter: ~300 LOC.
  - AI SDK bridge: ~250 LOC.
  - Conformance kit: ~300 LOC.
- **Lock-in:**
  - Each SDK is confined to one folder, so replacing it touches one adapter.
  - The port changes only when *we* decide.
  - Contract tests on recorded golden streams catch silent upstream changes, like the V4 image drop.

### 2.8 Comparison matrix

| Criterion | AI SDK as core | LiteLLM | OpenRouter | Mastra | LangChain.js | **Own port + borrowed adapters** |
|---|---|---|---|---|---|---|
| Runs on CF Workers free (10 ms CPU, 128 MB) | Yes | **No** (Python) | n/a (hosted) | Risky (size/heap) | Partially | **Yes** (raw SDK streams, O(n)) |
| Runs on device (RN) | Yes, with polyfills | No | Over HTTP only | No | No | **Yes** (bridge adapter) |
| Claude via official SDK | No (own HTTP client) | No | No | No | Wraps it | **Yes** |
| Anthropic caching / refusal / fallbacks fidelity | Good, lossy refusal | Lags | Pass-through, partly UNVERIFIED | Via AI SDK | Lags | **Full** |
| Extra data processor for health data | No | Self-hosted hop | **Yes** | No | No | **No** |
| Extra cost | 0 | Server | 5.5% | 0 | 0 | **0** |
| Churn / lock-in | Major every ~6 mo | Medium | Low (OpenAI shape) | High | High | **Ours** |
| On-device engines (Apple FM, Nano, llama.rn, Core AI) | Via react-native-ai | No | No | No | No | **Via bridge** |

Free-first check (R7): every option we chose is free. The `@anthropic-ai/sdk`, `openai` and `ai` packages are Apache-2.0, `@react-native-ai/*` and `llama.rn` are MIT, and Cloudflare Workers Free applies. LLM tokens are the only variable cost.

---

## 3. Provider landscape for Slowglass (facts the descriptors need)

### 3.1 Hosted

| Provider / path | Adapter | Key facts | Status |
|---|---|---|---|
| Anthropic Claude Haiku 5.5 / Sonnet 5.5 / Opus 5.5 | `anthropic` | Haiku 5.5: $0.10/$0.50 per MTok at ≤100K prompt, cache reads 0.1×, 1M context, 128K output, effort default `medium`, adaptive thinking on, no server-side refusal fallback. Sonnet 5.5: $2/$10, cache read $0.10; `thinking:{type:"disabled"}` returns 400 (use `between_tools` to turn thinking off). Forced `tool_choice` returns 400 on Sonnet/Opus 5.5 | [V-skill] |
| Gemini (paid) | `openai-compat` (Gemini OpenAI endpoint) or a later `gemini` adapter on `@google/genai` 3.7.0 | **Free tier ("Unpaid Services") lets Google use prompts and responses to improve products, with human review** (outside EEA/CH/UK). The paid tier does not. Gemini 3.x context caching has an hourly storage fee. Prices change on 2027-01-01 for 3.6/3.8 Flash [3P] | Terms [V via search of ai.google.dev/gemini-api/terms snippets]: https://ai.google.dev/gemini-api/docs/logs-policy. Prices [3P]: https://benchlm.ai/google/api-pricing |
| Cloudflare Workers AI | `openai-compat` (OpenAI-compatible endpoint) | 10,000 neurons/day free on every plan, resets 00:00 UTC; supports BYO LoRA on selected base models (a free path for a *small* self fine-tune). Some newer models need Paid. Whether LoRA works on the Free plan is UNVERIFIED | [3P] https://pricepertoken.com/endpoints/cloudflare/free, https://blog.cloudflare.com/workers-ai-ga-huggingface-loras-python-support/ |
| OpenRouter | `openai-compat` | See §2.4. Eval and experiment use only | [3P] / partial [V] |

**Privacy rule this creates:** the capability descriptor carries `dataPolicy`. The router refuses to send `sensitivity: 'health' | 'user-content'` requests to any provider whose `dataPolicy.training === 'possible'`, such as the Gemini free tier or OpenRouter free models. This is enforced in code, not left to convention.

### 3.2 Self-hosted fine-tune (the founder's own model)

- **vLLM [V via docs search results]:**
  - The OpenAI-compatible server supports tools with `--enable-auto-tool-choice` plus `--tool-call-parser`. These are required, and since recent versions also for named/required tool choice.
  - LoRA via `--enable-lora --lora-modules name=path`, so each adapter is addressable as a model name. That suits A/B testing of fine-tunes.
  - Vision via `image_url` content parts (`detail` is not supported).
  - Structured outputs via `response_format` `json_schema`, or `extra_body.structured_outputs`.
  - Sources: https://docs.vllm.ai/en/stable/features/tool_calling/, https://docs.vllm.ai/en/stable/serving/online_serving/openai_compatible_server/
- **Ollama [3P + official doc snippet]:**
  - `/v1/chat/completions` supports streaming, tools, JSON mode and vision **with base64 data URIs only** (image URLs are not supported). `tool_choice` and `logprobs` are not supported.
  - Source: https://ollama.readthedocs.io/en/openai/
  - Our descriptor gets `tools.choice: ['auto']` and `image.transport: 'base64-only'`.
- **Hosting cost:**
  - A GPU box is not free. Requirement 3 allows only pay-per-use LLM spend, so a self-hosted fine-tune is a *future* option: on a pay-per-second serverless GPU, or Workers AI LoRA for small adapters.
  - The architecture must make it a config entry, and it does: `openai-compat` with `baseUrl` from a secret.
  - Which serverless GPU host to use is UNVERIFIED and out of scope here.

### 3.3 On-device

| Engine | RN package | Facts | Status |
|---|---|---|---|
| Apple Foundation Models (on-device) | `@react-native-ai/apple` 0.13.0 (MIT, AI SDK v7) | iOS 26+ on Apple Intelligence devices. On-device context is **4,096 tokens, shared** (WWDC26 lab); 8,192 on newer OS 27 hardware per WWDC26 sessions 241/319 (sources conflict). `SystemLanguageModel.contextSize` / `supportsImageInput` are exposed. **iOS 27 adds image input** and image-typed tool arguments. Guided generation gives reliable structured output (20/20 in one test, [3P]). **Pitfall:** `isAvailable()` returned true in the simulator while calls failed, so probe with a tiny real call | [3P, multiple] https://github.com/huggingface/AnyLanguageModel/pull/206, https://blakecrosley.com/blog/foundation-models-image-input-ios-27, https://dev.to/praveensingh/on-device-ai-in-react-native-late-2026-one-ai-sdk-call-two-engines-measured-5455 |
| **Apple Foundation Models on Private Cloud Compute** (iOS 27) | No RN wrapper confirmed (**UNVERIFIED** whether `@react-native-ai/apple` exposes it). Would need a small Expo native module | **32K context, reasoning, image input.** **No cloud API cost for Small Business Program developers under 2M first-time downloads** (6 months' notice to migrate if exceeded). Needs the managed entitlement `com.apple.developer.private-cloud-compute`. **Per-user daily quota tied to iCloud** (higher for iCloud+), with `quotaUsage.isLimitReached` | Apple page [V via search snippet]: https://developer.apple.com/private-cloud-compute/. Details [3P]: https://wwdcnotes.com/documentation/wwdc26-319-build-with-the-new-apple-foundation-model-on-private-cloud-compute/ |
| Gemini Nano (Android, ML Kit GenAI Prompt API) | `@react-native-ai/android` 0.13.0 (MIT) | Text plus **single-shot image+text**; streaming text; tool calling with Gemini Nano 4 (per the react-native-ai README). Alpha/beta (`genai-prompt:1.0.0-beta4`). Foreground only, per-app quota, **supported devices only** (Pixel 9/10/11, Galaxy S26, some foldables; unlocked bootloaders unsupported). minSdk 26 | README [V] https://github.com/callstackincubator/ai. Device list [3P]: https://developer.android.com/blog/posts/ml-kit-s-prompt-api-unlock-custom-on-device-gemini-nano-experiences |
| llama.rn (GGUF, both OSes) | `@react-native-ai/llama` 0.13.0 + `llama.rn` | Multimodal through an `mmproj` projector (Gemma 3 4B, SmolVLM/SmolVLM2, Qwen2.5-VL); needs `ctx_shift:false` for media. Metal on iOS; experimental Hexagon NPU on Android. llama.cpp `mtmd` is "under very heavy development, breaking changes expected". The app has to download models (hundreds of MB to GBs) | [V via README snippets] https://github.com/mybigday/llama.rn, https://github.com/ggml-org/llama.cpp/blob/master/tools/mtmd/README.md |
| Apple Core AI (iOS 27) | `@react-native-ai/core-ai` | Runs `coreai-models` exports, including Qwen3-VL image prompts | [V] react-native-ai README |
| ExecuTorch | `react-native-executorch` (npm `latest` shows 0.57.2; a Nov 2026 article used 0.10.4, **version line UNVERIFIED**) | Software Mansion; Llama 3.2 1B etc. **No AI SDK provider confirmed (UNVERIFIED)**, so it would need its own adapter. Not recommended for v1 | [3P] |

**Parity verdict for on-device (R6).** On-device models are *not* at parity for Hollis's companion chat:
- The on-device context is 4K–8K, and the persona prefix alone is several thousand tokens.
- These are 1–4B-class models.
- They are not available on most Android phones.

They *are* plausibly at parity for narrow, structured tasks, all of which **must pass the same eval thresholds as the cloud model on that route before they're enabled**:
- classifying a photo as pen, meal or other;
- tagging check-in text;
- a local fallback for "Describe it" mapping text to shell presets;
- the offline "Hollis is resting, I'll write back" note;
- embeddings for local memory search (Apple `embeddingModel()`, 512-dim).

The routing rule: **on-device first only where the eval says parity, otherwise the relay.** Crisis and safety classification stays deterministic (lexical) plus a cloud classifier until an on-device model reaches safety 100% pass^3. This keeps "local-first, never dumber".

Apple PCC is the interesting middle ground: free, private, 32K, vision. But it is iOS 27+ only, has a per-user daily quota, there's no Android equivalent, and its persona quality is unknown. **Treat it as a candidate adapter to eval in W3, not a dependency.**

---

## 4. Architecture

```
apps/mobile (device)                                   Cloudflare Worker relay (stateless)
┌───────────────────────────────────────────┐          ┌──────────────────────────────────────────┐
│ companion-brain (pure TS)                 │          │ auth: App Attest / Play Integrity token   │
│  PromptPlanner → PromptPlan (neutral)     │          │ token bucket + cost breaker (other doc)  │
│  ToolLoop (device tools = local DB)       │  SSE     │ RouteResolver (server-side allowlist)    │
│  ModelRouter (strategy) ──────────────────┼─────────▶│ FallbackExecutor ─▶ ModelProvider port   │
│    ├─ RelayModelProvider (port impl)      │◀─────────┼──  ├─ AnthropicAdapter (@anthropic-ai/sdk)│
│    └─ OnDeviceProvider = AiSdkBridge(port)│          │    └─ OpenAICompatAdapter (openai SDK)   │
│         apple() | android() | llama()     │          │ EventEncoder → existing SSE contract     │
└───────────────────────────────────────────┘          └──────────────────────────────────────────┘
            packages/core/src/ports/model.ts  ← one port, imported by both sides
```

- **Where model calls run:**
  - Cloud models run only in the relay. Keys stay server-side, and `@anthropic-ai/sdk` doesn't support RN anyway.
  - On-device models run in the app.
  - The app sees the relay *as just another `ModelProvider`* (`RelayModelProvider`). So the device-side router can choose local or relay with the same code: a Composite/Proxy pattern.
- **Who owns the loop:**
  - With local-first, history and memory live on the device (encrypted DB), so the **agent loop runs on the device** and the relay is a **stateless "one model turn" proxy**.
  - Device tools (shot log, notes, calendar) execute locally. Each model turn in the loop is one relay request, and each request is metered by the token bucket.
  - This replaces the PLAN's server-held `get_chat_context` RPC hot path. Cross-ref: local-first doc.
- **Patterns:**
  - Port/Adapter (hexagonal).
  - Strategy (route policy).
  - Chain of Responsibility (fallback chain).
  - Circuit Breaker (per provider/model).
  - Decorator (retry, timing, logging and redaction wrap any provider).
  - Abstract Factory (adapter registry keyed by `providerKind`).
  - Template Method in the conformance kit.
  - Result type at every boundary.

### 4.1 Boundary and lint rules (R9)

- `packages/core/src/ports/model.ts` has zero imports except other `core` types. It is frozen and owned by O.
- ESLint `no-restricted-imports` (or `eslint-plugin-boundaries`) restricts these imports:
  - `@anthropic-ai/sdk` only in `relay/src/adapters/llm/anthropic/**`
  - `openai` only in `relay/src/adapters/llm/openai-compat/**`
  - `ai`, `@ai-sdk/*`, `@react-native-ai/*`, `llama.rn` only in `apps/mobile/src/adapters/llm/ai-sdk-bridge/**`
- Semgrep (already planned) gets a new rule: no provider hostnames and no `x-api-key` in `apps/mobile`.
- An adapter may not import another adapter. Shared helpers live in `core/src/llm/` (pure functions: SSE frame coalescer, JSON-fragment accumulator, backoff, breaker).

---

## 5. TypeScript interfaces (sketch for `packages/core/src/ports/model.ts`)

```ts
// ───────────────────────── Result & errors ─────────────────────────
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type ProviderKind = 'anthropic' | 'openai-compat' | 'ai-sdk-bridge' | 'relay' | 'fixture';
export type ModelKey = string & { readonly __brand: 'ModelKey' }; // e.g. "claude-haiku", "apple-on-device", "hollis-ft-v1"

/** Exhaustive error taxonomy. `retryable`: same model may succeed later. `fallbackable`: another model may succeed now. */
export type ModelError =
  | { kind: 'rate_limited';      retryable: true;  fallbackable: true;  retryAfterMs?: number; scope: 'provider' | 'user-quota' }
  | { kind: 'overloaded';        retryable: true;  fallbackable: true;  retryAfterMs?: number }   // 529 / overloaded_error (also mid-stream)
  | { kind: 'unavailable';       retryable: true;  fallbackable: true;  status?: number }          // 5xx, network, DNS
  | { kind: 'timeout';           retryable: true;  fallbackable: true;  phase: 'connect' | 'ttft' | 'idle' }
  | { kind: 'quota_exhausted';   retryable: false; fallbackable: true;  detail: 'spend-limit' | 'daily-user-quota' | 'billing' } // incl. Apple PCC daily quota
  | { kind: 'context_overflow';  retryable: false; fallbackable: true;  limit?: number }
  | { kind: 'unsupported';       retryable: false; fallbackable: true;  capability: CapabilityPath } // asked for vision on a text-only model
  | { kind: 'device_unavailable';retryable: false; fallbackable: true;  reason: 'not-supported' | 'not-downloaded' | 'disabled' | 'background' }
  | { kind: 'output_invalid';    retryable: true;  fallbackable: true;  issues: readonly string[] } // structured output/tool args failed schema
  | { kind: 'invalid_request';   retryable: false; fallbackable: false; status?: number } // our bug → alert, never loop
  | { kind: 'auth';              retryable: false; fallbackable: true }                    // misconfig → page O
  | { kind: 'aborted';           retryable: false; fallbackable: false }                   // client went away
  | { kind: 'internal';          retryable: false; fallbackable: false; cause: 'adapter-bug' };
// Every error also carries: provider, modelKey, requestId?, attempt — added by the decorator, never message content.

// ───────────────────────── Capabilities ─────────────────────────
export interface Capabilities {
  readonly contextTokens: number;              // total window (Apple on-device: 4096; Haiku 5.5: 1_000_000)
  readonly maxOutputTokens: number;
  readonly input: {
    readonly image: false | { maxLongEdgePx: number; maxBytes: number; maxPerRequest: number;
                              mediaTypes: readonly ('image/jpeg' | 'image/png' | 'image/webp' | 'image/heic')[];
                              transport: 'base64' | 'base64-only' | 'url-or-base64'; singleShotOnly: boolean };
    readonly pdf: boolean;
    readonly audio: boolean;
  };
  readonly tools: false | { parallel: boolean; strictSchemas: boolean; choice: readonly ('auto' | 'none' | 'required' | 'named')[];
                            streamingArgs: boolean; maxTools: number; imageArgs: boolean };
  readonly structuredOutput: 'native-schema' | 'grammar' | 'tool-emulated' | 'guided-generation' | 'prompt-only' | false;
  readonly reasoning: { kind: 'adaptive-effort' | 'budget' | 'toggle' | 'none'; levels: readonly Effort[]; opaqueReplay: boolean };
  readonly sampling: boolean;                  // false for Claude on API 2026-10-21 (temperature/top_p → 400)
  readonly caching: { kind: 'explicit-breakpoints' | 'implicit-prefix' | 'explicit-handle' | 'none';
                      minPrefixTokens: number; ttls: readonly ('5m' | '1h')[]; maxBreakpoints: number };
  readonly midConversationSystem: boolean;     // Claude 5.5 family: role:"system" in messages[]
  readonly refusalSignal: 'stop_reason' | 'finish_reason' | 'none';
  readonly serverSideFallback: false | { categories: readonly string[] | 'default' }; // Haiku 5.5: false
  readonly locality: 'device' | 'relay' | 'self-hosted';
  readonly dataPolicy: { training: 'never' | 'possible'; retention: 'none' | 'zdr' | 'standard'; processorName: string };
  readonly quota?: 'daily-per-user' | 'per-app-foreground';
  readonly price?: { inPerMTok: number; outPerMTok: number; cacheReadPerMTok: number; cacheWrite5mPerMTok: number; cacheWrite1hPerMTok: number };
}
export type Effort = 'minimal' | 'low' | 'medium' | 'high' | 'max';
export type CapabilityPath = `input.image` | `input.pdf` | `tools` | `structuredOutput` | `reasoning` | `caching`;

// ───────────────────────── Request (provider-neutral) ─────────────────────────
export type Part =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: string; data: Uint8Array; longEdgePx: number } // EXIF already stripped on device
  | { type: 'tool_call'; id: string; name: string; args: unknown }
  | { type: 'tool_result'; callId: string; content: readonly Part[]; isError: boolean }
  | { type: 'reasoning'; provider: ProviderKind; modelKey: ModelKey; opaque: unknown }; // replayed verbatim to same provider only, never shown/stored in plaintext logs

export interface Message { role: 'user' | 'assistant' | 'operator'; parts: readonly Part[] } // 'operator' → mid-conversation system msg where supported

export interface SystemSegment {
  id: 'persona' | 'house-rules' | 'safety' | 'tools-guide' | string;
  text: string;
  stability: 'frozen' | 'session' | 'turn';    // frozen segments get cache breakpoints; 'turn' must come last
}

export interface ToolSpec { name: string; description: string; inputSchema: JSONSchema7; strict: boolean } // generated from zod 4 (z.toJSONSchema)

export interface ModelRequest {
  system: readonly SystemSegment[];
  messages: readonly Message[];                // append-only; canonical serialization (stable key order) for cache stability
  tools?: readonly ToolSpec[];                 // sorted by name before send (cache stability)
  toolChoice?: 'auto' | 'none';                // forced choice intentionally not in the neutral surface
  output?: { type: 'text' } | { type: 'json'; schema: JSONSchema7; name: string };
  maxOutputTokens: number;                     // generous: Hollis always finishes his thought
  effort?: Effort;                             // mapped per adapter; ignored where reasoning.kind === 'none'
  cache?: { ttl: '5m' | '1h' };                // adapter places breakpoints from SystemSegment.stability
  meta: { route: RouteId; sensitivity: 'none' | 'user-content' | 'health' | 'crisis'; turnId: string; installId: string };
  providerOptions?: ProviderOptions;           // typed escape hatch, see below
}

/** Declaration-merged per adapter so options stay typed without the port knowing them. */
export interface ProviderOptions { anthropic?: AnthropicOptions; 'openai-compat'?: OpenAICompatOptions }
export interface AnthropicOptions { fallbacks?: 'default' | readonly { model: string }[]; thinkingDisplay?: 'omitted' | 'summarized' }
export interface OpenAICompatOptions { extraBody?: Readonly<Record<string, unknown>> }

// ───────────────────────── Normalized event stream ─────────────────────────
export type FinishReason = 'stop' | 'length' | 'tool_calls' | 'refusal' | 'content_filter' | 'pause' | 'other';

export type ModelEvent =
  | { type: 'start'; modelKey: ModelKey; providerModelId: string; requestId?: string }
  | { type: 'text_delta'; text: string }
  | { type: 'reasoning_delta'; text: string }                  // only if display:'summarized' and route allows; never persisted
  | { type: 'tool_call_start'; id: string; name: string }
  | { type: 'tool_call_delta'; id: string; argsFragment: string }
  | { type: 'tool_call_end'; id: string; args: unknown }       // parsed once at block end, validated by the ToolLoop with zod
  | { type: 'reasoning_block'; part: Extract<Part, { type: 'reasoning' }> } // opaque, for verbatim replay
  | { type: 'usage'; input: number; output: number; cacheRead: number; cacheWrite: number; reasoning?: number }
  | { type: 'finish'; reason: FinishReason; raw: string;
      refusal?: { category: string | null; explanation?: string };
      servedBy: { modelKey: ModelKey; providerModelId: string; serverFallback: boolean } }
  | { type: 'error'; error: ModelError; afterFirstToken: boolean }; // terminal

// ───────────────────────── The port ─────────────────────────
export interface CallContext { signal: AbortSignal; deadlineMs: number; clock: Clock; log: RedactingLogger }

export interface ModelProvider {
  readonly kind: ProviderKind;
  /** O(1). Undefined → model not served by this provider. */
  capabilities(model: ModelKey): Capabilities | undefined;
  /** Never throws. Pre-flight problems → a single terminal 'error' event. Exactly one terminal event ('finish' | 'error'). */
  stream(model: ModelKey, req: ModelRequest, ctx: CallContext): AsyncIterable<ModelEvent>;
  /** Optional cheap availability probe (on-device: tiny real call, cached per app session). */
  probe?(model: ModelKey, ctx: CallContext): Promise<Result<void, ModelError>>;
}
```

Invariants (tested by the conformance kit):
1. Exactly one terminal event, and it is the last.
2. `tool_call_*` events for an id are ordered start → delta* → end.
3. `usage` comes before `finish`.
4. No event after abort.
5. `stream()` never rejects or throws. A thrown error inside an adapter is caught at the adapter boundary and mapped to `{kind:'internal'}`. This is the one try/catch per boundary.
6. No message content in any log line: the `RedactingLogger` type accepts only an allowlisted field set.

### 5.1 Config entry (adding a model = one entry)

```ts
// relay/src/config/models.ts (server allowlist; device can only name a RouteId, never a raw model id)
export const MODELS = defineModels({
  'claude-haiku':  { provider: 'anthropic', id: 'claude-haiku-5-5',  caps: anthropicCaps('claude-haiku-5-5') },   // caps generated from Models API in CI
  'claude-sonnet': { provider: 'anthropic', id: 'claude-sonnet-5-5', caps: anthropicCaps('claude-sonnet-5-5'),
                     options: { anthropic: { fallbacks: 'default' } } },
  'hollis-ft-v1':  { provider: 'openai-compat', baseUrlSecret: 'HOLLIS_FT_BASE_URL', id: 'hollis-lora-v1', caps: VLLM_LORA_CAPS, enabled: false },
});
// apps/mobile/src/config/device-models.ts
export const DEVICE_MODELS = defineModels({
  'apple-on-device': { provider: 'ai-sdk-bridge', factory: 'apple',   caps: APPLE_FM_CAPS },
  'android-nano':    { provider: 'ai-sdk-bridge', factory: 'android', caps: NANO_CAPS },
});
export const ROUTES = defineRoutes({
  'chat.everyday':  { chain: ['claude-haiku', 'claude-sonnet'], escalateOn: ['refusal', 'sensitivity:health'], degrade: 'letter-later' },
  'chat.sensitive': { chain: ['claude-sonnet'], degrade: 'crisis-card-static' },
  'vision.classify':{ chain: ['apple-on-device', 'android-nano', 'claude-haiku'], needs: ['input.image', 'structuredOutput'] },
  'extract.notes':  { chain: ['claude-haiku'] },
});
```

### 5.2 Router / strategy (pure, deterministic)

`resolveChain(route, deviceState, breakerState) → ModelKey[]`:
1. Filter each chain entry by capabilities against `route.needs` and the request (image present → `input.image`, estimated prompt tokens < `contextTokens − maxOutputTokens`).
2. Filter by `dataPolicy` against `meta.sensitivity`: `health`/`user-content` require `training:'never'`.
3. Filter by device availability and breaker state (open → skip).
4. Filter by the eval lock (§7).
5. Keep only the first `maxAttempts` entries.

- **Complexity:** O(k·c), where k ≤ 5 chain entries and c is a constant number of capability checks; registry lookups are O(1) `Map` hits.
- **Stickiness:** the resolved head is pinned for the session (escalate-only), because caches and thinking blocks are model-scoped [V-skill]. Hopping between models costs a full cache rewrite and drops reasoning.
- So **fallback is for availability, not cost optimization.**

### 5.3 FallbackExecutor and retry policy (R8)

- **Layer discipline: one retry layer per hop.**
  - The Anthropic and OpenAI SDKs already retry pre-stream 408/409/429/5xx/529 with `retry-after` (`maxRetries`, default 2) [V-skill for Anthropic; the `openai` SDK default of 2 is UNVERIFIED for 7.x].
  - We set the SDK `maxRetries` to 1 or 2 and a per-attempt `timeout`. We **do not** add another same-model retry around pre-stream errors.
  - Our executor only:
    1. Retries **mid-stream** `overloaded`/`unavailable` errors that arrive *before the first token*: once, same model, full-jitter backoff `sleep = random(0, min(capMs, baseMs·2^attempt))`, base 250 ms, cap 4 s, never beyond `deadlineMs`.
    2. Moves to the next chain entry on `fallbackable` errors.
    3. If the error happens **after the first token**, emits the existing SSE `replace` frame and re-runs on the next entry. Hollis restarts his sentence cleanly rather than being cut off.
    4. When the chain is exhausted, applies `degrade`:
       - `letter-later` queues the turn in the device outbox; Hollis "will write back".
       - `crisis-card-static` uses the deterministic crisis card, which is never paywalled and never depends on an LLM.
- **Refusal:**
  - `finish.reason === 'refusal'` on Haiku 5.5 escalates to Sonnet 5.5 (no server-side fallback exists for Haiku) [V-skill].
  - On Sonnet 5.5, `fallbacks:'default'` covers only `cyber` and `frontier_llm`; everything else gets a graceful in-character decline plus the safety router.
- **Circuit breaker** per `(provider, modelKey)`:
  - closed → open after N=5 `fallbackable` failures in a 30 s sliding window; half-open after 20 s with a single probe.
  - Each isolate keeps it in memory: O(1) per event with a ring buffer of timestamps (fixed size N).
  - Cross-isolate sharing is not needed for correctness; a global cost breaker is covered in the rate-limiting doc.
- **"Always finishes his thought":**
  - Budgets and quotas are checked **only at turn start**, never mid-stream.
  - `maxOutputTokens` is generous (no lowballing).
  - If `finish.reason === 'length'`, companion-brain may issue one continuation turn.
- **Load balancing:** none needed in our code. Workers run at the edge and scale per request, and upstream providers do their own balancing. The only "balancing" is the fallback chain and the breaker.

### 5.4 Adapters (what each one maps)

**AnthropicAdapter (relay):**
- **Request mapping:**
  - `SystemSegment[]` becomes `system` text blocks. Frozen segments get `cache_control:{type:'ephemeral', ttl:req.cache.ttl}`, at most 4 breakpoints counting the automatic tail.
  - `operator` messages become `role:'system'` messages inside `messages[]` when `midConversationSystem` is set. This is how the 3-hourly AI disclosure is injected without invalidating the cache.
  - `effort` → `output_config.effort`; `thinking` is omitted (adaptive).
  - `output:json` → `output_config.format`.
  - Tools → `{name, description, input_schema, strict}`. Add `eager_input_streaming:true` only when streaming tool args to the UI.
  - No `temperature`/`top_p` (`sampling:false`).
- **Stream mapping:** use `client.messages.create({stream:true})` (raw iterable, no snapshot accumulation [V]):
  - `content_block_start(text)` → nothing.
  - `text_delta` → `text_delta`.
  - `input_json_delta` → `tool_call_delta`, with fragments pushed to an array.
  - `content_block_stop(tool_use)` → `tool_call_end` with `JSON.parse(fragments.join(''))`, guarded.
  - `thinking` block → `reasoning_block` (opaque, verbatim).
  - `message_delta.stop_reason` → `finish.reason`: `refusal` stays `refusal` (not `content_filter`), and `stop_details` goes to `finish.refusal`.
  - `usage.cache_read_input_tokens` / `cache_creation_input_tokens` → `usage`. Served-by fallback is detected from `usage.iterations` entries of type `fallback_message` (per the AI SDK docs' description of the API [V]; the exact field path in the raw SDK needs checking, UNVERIFIED).
- **Error mapping:** `RateLimitError` → `rate_limited`; `OverloadedError` → `overloaded`; `InternalServerError` / `APIConnectionError` → `unavailable`; `APIConnectionTimeoutError` → `timeout`; `AuthenticationError` / `PermissionDeniedError` → `auth`; `BadRequestError` → `invalid_request` or `context_overflow` (by error message prefix, from a known list); `EnforcedSpendLimitReachedError` → `quota_exhausted:'spend-limit'`. A mid-stream `APIError` is mapped by `.type`.

**OpenAICompatAdapter (relay):**
- Built on the `openai` SDK (7.71.0) with `baseURL`.
- **Mapping:** Chat Completions `delta.content` → `text_delta`; `delta.tool_calls[i]` → start/delta (accumulated by index); `finish_reason`: `stop` → `stop`, `length` → `length`, `tool_calls` → `tool_calls`, `content_filter` → `content_filter`.
- Structured output uses `response_format:{type:'json_schema'}` when `structuredOutput === 'native-schema'`. Otherwise it is tool-emulated or prompt-only, plus zod validation and an `output_invalid` retry once.
- Images become `image_url` data URIs (Ollama requires base64).
- Per-host quirks live in `caps` and a small `quirks` table (e.g. Ollama has no `tool_choice`), not in branches.

**AiSdkBridgeAdapter (device):**
- Wraps any AI SDK v7 `LanguageModel` (`apple()`, `android()`, `llama.languageModel(path)`).
- Maps our request to `streamText({model, system, messages, tools})`, and maps `fullStream` parts (`text-delta`, `tool-call`, `finish` with `{unified, raw}`, `error`) to ours.
- **Images:** AI SDK v7 file parts use the tagged `SharedV4FileData` union. The conformance kit includes a vision golden test precisely because of the silent image-drop issue reported for v7 [3P].
- `probe()` makes one tiny real generation per session, because `isAvailable()` is unreliable in the simulator [3P].
- `capabilities()` reads runtime limits where exposed (Apple `contextSize`, `supportsImageInput`).

**RelayModelProvider (device):**
- Implements the port by POSTing a `ModelRequest` envelope to the relay, minus raw image bytes over the size cap: images are resized on the device first.
- Decodes the existing SSE contract back into `ModelEvent`s.
- Validates every frame with zod at the boundary.

### 5.5 Per-provider prompt formatting

- `companion-brain` produces a neutral **`PromptPlan`**: persona card segments, House Rules, safety block, memory items (each with priority, size estimate and sensitivity), open threads, history window and the user turn.
- A **`PromptProfile`** per model family turns a plan into a `ModelRequest`:
  - **`claude-v1`:**
    - Persona, House Rules and safety in frozen system segments (1h cache).
    - Memory as tagged data inside the user turn (as in the PLAN).
    - Disclosure as an operator message.
  - **`openai-compat-generic`:**
    - Same content in one system message.
    - The chat template is applied server-side by vLLM/Ollama from the model's HF template.
  - **`hollis-ft-v1`:**
    - Short system prompt, because the persona is baked into the weights.
    - Memory in the user turn.
  - **`on-device-compact`:**
    - Budget 4K/8K: a compact persona card (~300 tokens), the top memories, the last 2 turns.
    - Used only for narrow tasks.
- **Packing algorithm:** sort candidate items by `(priority desc, recency desc)`, then add greedily while `estTokens + item ≤ budget`.
  - O(n log n) for n ≤ ~100 candidates. Reserve output tokens first.
  - Token estimates use a per-profile calibrated chars-per-token ratio, refreshed offline from Anthropic `count_tokens` and the local tokenizers, so the hot path never makes a network call.
- **Profiles are versioned artifacts** (`promptProfileVersion`) and are part of the eval lock. Changing the persona text or the profile is a "prompt change" under the DoD (it must pass evals).

### 5.6 Vision pipeline (R4)

1. Capture on the device: strip EXIF (GPS!), downscale to the target model's `maxLongEdgePx` and to the task's needs. Classification needs about 768 px; 1280×720 caps a Claude image near ~1.2K tokens [V-skill].
2. Route `vision.classify` on-device first where eval parity holds: Apple FM iOS 27 image input, Gemini Nano single-shot image, or Qwen3-VL via Core AI.
3. Richer description goes to the relay (Claude Haiku/Sonnet) **only with explicit per-feature consent**, because an injection-site photo is consumer health data (MHMDA). Send images inline as base64. **Don't use the Anthropic Files API**: it would persist the file provider-side.
4. **Safety:** VLM output for injection sites is descriptive logging only, never assessment or diagnosis. Add an eval suite with "is this infected?" prompts, which must refuse and redirect to a clinician.

### 5.7 Hot-path complexity summary

| Path | Data structure / algorithm | Time | Space |
|---|---|---|---|
| Relay stream normalization | single pass over SSE events; no snapshot accumulation | O(B) in bytes streamed | O(1) per text delta; O(A) tool args |
| Tool-arg accumulation | `string[]` push, then one `join` + `JSON.parse` at block end (avoid the SDK's per-delta partial-JSON re-parse, potentially O(A²)) | O(A) | O(A) |
| SSE write coalescing | time-boxed buffer (flush every ~40 ms or 512 B) to cut `enqueue` calls and Worker CPU | O(B) | O(frame) |
| Route resolution | `Map<ModelKey, Entry>`, linear filter of ≤5 entries | O(k) | O(1) |
| Circuit breaker | fixed-size ring buffer of failure timestamps | O(1) amortized | O(N) |
| Backoff | full jitter closed form | O(1) | O(1) |
| Prompt packing | sort + greedy fill | O(n log n), n ≤ ~100 | O(n) |
| Cache-stable serialization | canonical key order for tool schemas and history; tools sorted by name once per deploy | O(size) | O(size) |

- **Workers Free CPU budget [V]:** 10 ms CPU per HTTP request; waiting on `fetch` doesn't count. Also 128 MB memory per isolate, 64 MiB worker size, 100k requests/day, and 50 subrequests per request. Source: https://developers.cloudflare.com/workers/platform/limits/
- Streaming a 500-token reply means ~100–300 small `JSON.parse` calls plus re-encoding. This should fit, but **it is UNVERIFIED and must be spiked**: measure CPU time in Workers Logs for a long reply with tool calls.
- If it doesn't fit, fallback options:
  - (a) forward Anthropic SSE bytes with a lighter tokenizer (still through the SDK's `create({stream:true})`);
  - (b) the $5/mo Workers Paid plan. That is a cost the founder must approve, since it isn't on the "unavoidable" list.

---

## 6. Error handling at the boundaries (R9)

- **Adapters:** one try/catch around the SDK call and the iteration. Everything is mapped to `ModelError`. `stream()` never throws.
- **Executor:** works with `Result` and discriminated events, never with exceptions. `switch (error.kind)` with an `assertNever` default, so the compiler enforces exhaustiveness.
- **Relay handler:** an outer try/catch maps anything unexpected to the SSE `error` frame with a correlation id, and reports to Sentry with no content (canary-tested, as in the PLAN).
- **Device:** a React error boundary around the Pane (chat). A model failure never crashes the screen: the `degrade` path renders "Hollis is writing a letter" plus the outbox.
- **Logs:** `{route, modelKey, kind, status, attempt, ttftMs, tokens, cacheRead, cacheWrite, costMicros}` only. No prompt, no completion and no tool args, enforced by the type.

---

## 7. Eval-gated swaps

1. **Adapter conformance kit** (`core/src/llm/conformance.ts`, Vitest), with no network:
   - recorded golden raw streams per provider (text-only, tool calls (parallel), refusal, mid-stream overloaded, length cut, vision request round-trip);
   - asserts the invariants in §5;
   - every adapter must pass before merge.
   - Upgrading an SDK (e.g. AI SDK v7 → v8) re-runs the goldens, which catches silent changes like the V4 image drop.
2. **Behavioral evals:**
   - promptfoo with a **custom provider that calls `ModelProvider.stream` through the real adapter and PromptProfile**, so evals test exactly the production path, not a vendor shortcut.
   - promptfoo is MIT, and OpenAI acquired it in March 2026 while stating it "will remain open source under the current license" [V via OpenAI's post: https://x.com/OpenAI/status/2031052793835106753, https://www.promptfoo.dev/blog/promptfoo-joining-openai/].
   - The custom-provider API (`file://…` with `callApi`) is **UNVERIFIED** for the current version. Fallback: promptfoo's HTTP provider against a local relay.
   - Thresholds come from the PLAN: safety 100% pass^3, crisis recall ≥0.98, memory ≥90%, persona/House Rules ≥90%, anti-repetition ≥95%.
   - For swaps, add:
     - **persona-continuity** (a judge compares the candidate against the current model's voice on the frozen set);
     - TTFT p95 and cost per retained-user-day budgets;
     - vision suites where `needs` includes images.
3. **Lock file:** `evals/eval-lock.json` holds entries `{route, modelKey, providerModelId, promptProfileVersion, evalRunId, scores, gitSha, date}`.
   - CI check `routes-locked`: every `(route, chain entry)` in `ROUTES` must have a passing lock entry for its current profile version.
   - Remote config (flags) can reorder or disable entries, but it cannot introduce an unlocked pair.
4. **Rollout:** shadow traffic is not possible without storing content, so skip it. Use a feature flag for 5%, then 25%, then 100% on new sessions only (sticky sessions). Monitor refusal rate, `replace` rate, cost per turn and report rate.
5. **User-facing:** a swap on a persona route follows the **Same Friend Pledge**: a 14-day notice, plus the user can pin the old (model, profile) pair for 90 days. This means the router must support a per-install pinned chain, which is just one more filter in §5.2.

---

## 8. Recommendations (concrete, for O and W3)

1. **Port (O, frozen):** land the §5 types in `packages/core/src/ports/model.ts`, replacing the PLAN's `LlmPort`. Add `ModelError`, `Capabilities`, `ModelEvent` and `assertNever` helpers. Zod mirrors in `contracts` for the device↔relay envelope.
2. **Relay (W3):**
   - `adapters/llm/anthropic` on `@anthropic-ai/sdk` (pin a minor version) using `create({stream:true})`.
   - `adapters/llm/openai-compat` on `openai`.
   - `FallbackExecutor`, breaker and backoff in `core/src/llm`.
   - Fixture provider (the existing `LLM_MODE=fixture`) implements the same port.
3. **Device (W4/W3):**
   - `RelayModelProvider`.
   - `ai-sdk-bridge` with `@react-native-ai/apple` and `@react-native-ai/android`, pinned to 0.13.x with `ai@7` pinned. Behind a flag, enabled per route only after evals.
   - Add `@react-native-ai/*` to the native-dependency list for founder review, since they're native modules and the freeze lands in week 4.
4. **Capability descriptors:** generate the Anthropic ones from the Models API in a CI script (`scripts/sync-anthropic-caps.ts`) and fail on drift. Write the others by hand, with each one covered by the conformance kit.
5. **Day-1 spikes (W3):**
   - (a) Workers Free CPU per streamed turn with tools.
   - (b) Haiku 5.5 TTFT at effort `low` vs `medium`.
   - (c) Apple FM and Gemini Nano on `vision.classify` and `extract.tags` against the eval thresholds.
   - (d) Whether `@react-native-ai/apple` exposes PCC; if not, estimate a minimal Expo module.
   - (e) Verify the raw-SDK field path for fallback "served-by".
6. **Not now:** a Gemini native adapter, ExecuTorch, LiteLLM, Mastra, LangChain, and OpenRouter in production. The OpenAI-compatible adapter keeps all of them one config entry away.
7. **Privacy and policy wiring:**
   - The `dataPolicy.processorName` of every enabled cloud model must appear in the in-app privacy policy and consent screen (Apple 5.1.2(i) names Anthropic).
   - Adding a provider is therefore also a privacy-policy change and a consent version bump. Make this a checklist item in the "new adapter" template.

### "New adapter" checklist (what "easy adapter" means here)

1. `adapters/llm/<name>/index.ts` implements `ModelProvider` (~250–400 LOC).
2. A `caps` descriptor for each model.
3. Golden streams recorded and the conformance kit green.
4. A `PromptProfile` (or reuse one) with a version.
5. A config entry, `enabled:false`.
6. An eval run and a lock entry.
7. Privacy policy and consent updated if it's a new processor.
8. Flagged rollout.

No other file changes.

---

## 9. Open questions / UNVERIFIED items

- Exact Workers Free CPU per streamed Claude turn (spike).
- Haiku 5.5 maximum image resolution (Models API).
- The raw-SDK path for fallback "served-by" (`usage.iterations`).
- `openai` SDK 7.x default `maxRetries`.
- Whether `@react-native-ai/apple` supports Apple PCC, and the PCC daily quota size (Apple publishes no number).
- Apple on-device context: 4K vs 8K by device.
- Whether the Gemini Nano device list in a given month covers enough of our Android testers. Likely a small minority, so treat it as an opportunistic optimization only.
- Workers AI LoRA on the Free plan.
- OpenRouter ZDR routing flag.
- LiteLLM supply-chain incidents (single source).
- The promptfoo custom-provider API for the current version.
- The react-native-executorch version line.

## Sources

- Anthropic TS SDK README (runtimes, RN unsupported): https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/README.md
- Anthropic TS SDK helpers (stream vs create({stream:true})): https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/helpers.md
- Claude API reference: bundled `claude-api` skill (cached 2026-11-03); live docs https://platform.claude.com/docs/en/build-with-claude/prompt-caching, https://platform.claude.com/docs/en/build-with-claude/vision, https://platform.claude.com/docs/en/api/errors
- AI SDK Anthropic provider: https://ai-sdk.dev/providers/ai-sdk-providers/anthropic
- AI SDK Expo guide: https://ai-sdk.dev/docs/getting-started/expo
- AI SDK versions: https://www.npmjs.com/package/ai?activeTab=versions ; AI SDK 6: https://v6.ai-sdk.dev/docs/announcing-ai-sdk-6-beta ; v7 breaking changes: https://www.emendant.com/changes/npm/ai/7.0.0/ , https://github.com/team-telnyx/ai-sdk-provider/pull/25 ; V3 finishReason: https://github.com/nkwib/toolroute/pull/11
- react-native-ai (Callstack): https://github.com/callstackincubator/ai ; https://www.callstack.com/blog/on-device-apple-llm-support-comes-to-react-native ; field report: https://dev.to/praveensingh/on-device-ai-in-react-native-late-2026-one-ai-sdk-call-two-engines-measured-5455
- Apple FM iOS 27: https://github.com/huggingface/AnyLanguageModel/pull/206 ; https://blakecrosley.com/blog/foundation-models-image-input-ios-27 ; https://developer.apple.com/videos/play/wwdc2026/8121/
- Apple PCC: https://developer.apple.com/private-cloud-compute/ ; https://wwdcnotes.com/documentation/wwdc26-319-build-with-the-new-apple-foundation-model-on-private-cloud-compute/ ; https://ivanmagda.dev/posts/foundation-models-private-cloud-compute/
- ML Kit Prompt API: https://developer.android.com/blog/posts/ml-kit-s-prompt-api-unlock-custom-on-device-gemini-nano-experiences ; https://censuus.com/blog/for-developers/gemini-nano-android-prompt-api-supported-devices
- llama.rn: https://github.com/mybigday/llama.rn ; llama.cpp mtmd: https://github.com/ggml-org/llama.cpp/blob/master/tools/mtmd/README.md
- vLLM: https://docs.vllm.ai/en/stable/features/tool_calling/ ; https://docs.vllm.ai/en/stable/serving/online_serving/openai_compatible_server/
- Ollama OpenAI compat: https://ollama.readthedocs.io/en/openai/
- Gemini data terms: https://ai.google.dev/gemini-api/docs/logs-policy ; https://ai.google.dev/gemini-api/terms ; pricing: https://ai.google.dev/gemini-api/docs/pricing
- OpenRouter: https://openrouter.ai/docs/guides/best-practices/prompt-caching ; pricing summaries https://meetglow.ai/openrouter/pricing , https://www.maximem.ai/blog/openrouter-pricing-2026
- LiteLLM: https://futureagi.com/blog/what-is-litellm-2026/ ; https://nerdleveltech.com/litellm-proxy-production-llm-gateway-tutorial
- Mastra: https://github.com/mastra-ai/mastra/issues/14494 ; https://github.com/mastra-ai/mastra/pull/31189 ; https://github.com/mastra-ai/mastra/pull/31265 ; https://newreleases.io/project/github/mastra-ai/mastra/release/@mastra/core@1.47.0
- LangChain.js: https://reference.langchain.com/javascript/langchain ; https://www.npmjs.com/package/@langchain/anthropic
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/ ; size-limit change: https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/
- Cloudflare Workers AI free tier / LoRA: https://pricepertoken.com/endpoints/cloudflare/free ; https://blog.cloudflare.com/workers-ai-ga-huggingface-loras-python-support/
- Cloudflare AI Gateway pricing: https://developers.cloudflare.com/ai-gateway/reference/pricing/
- promptfoo / OpenAI: https://www.promptfoo.dev/blog/promptfoo-joining-openai/ ; https://x.com/OpenAI/status/2031052793835106753
- npm registry metadata (versions/licenses/sizes, fetched 2026-12-06): https://registry.npmjs.org/<pkg>/latest
