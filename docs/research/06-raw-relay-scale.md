# 06 (raw): Stateless LLM relay, abuse protection and scale

Research date: 2026-12-06. Author: research subagent (relay-scale topic).
Scope: the server piece left once Slowglass goes local-first (no accounts, on-device encrypted DB). This piece is a **stateless relay** that holds the LLM API keys, stops abuse and routes each request to a model provider.

Legend: **[V]** = verified against the cited source today. **[UNVERIFIED]** = inference, third-party claim or not yet testable; needs a spike before anyone relies on it. **[M]** = measured locally (method given).

---

## 0. TL;DR (decisions proposed to the orchestrator)

1. **Host the relay on Cloudflare Workers Free, not on Supabase Edge Functions.**
   - Workers Free gives 100k requests/day, unlimited wall-clock time for streaming HTTP and no egress fees.
   - Durable Objects (SQLite-backed) are included on the Free plan, which covers strict per-install counters.
   - Supabase Free is weaker for this job:
     - 500k invocations/month.
     - 5 GB/month egress, and SSE responses count as egress.
     - Projects can be paused after 7 days of low activity.
     - Postgres counters live in one region, so every counter check adds a round trip.
   - Move to Workers Paid ($5/mo) only after ~3–8k DAU, or if relay CPU p99 gets close to the 10 ms Free limit.
2. **Use one relay endpoint and keep provider adapters behind a `ModelProvider` port.**
   - The relay injects the persona prefix, which is the same for every user.
   - It enforces policy, picks an upstream from a config route table, retries or falls back before the first byte, and normalizes the provider stream into the Slowglass SSE event union.
   - On-device models implement the same port inside the app and never touch the relay.
   - The Claude adapter uses the official `@anthropic-ai/sdk`, which supports Cloudflare Workers but not React Native. That is a second reason the Claude adapter lives in the relay.
3. **Abuse protection without accounts uses layers:**
   - Install-bound key attestation: App Attest on iOS, Play Integrity on Android.
   - Short-lived relay session tokens.
   - A per-install token bucket measured in micro-dollars (a Durable Object, O(1)).
   - A cheap per-location burst limit (the Workers Rate Limiting binding).
   - A global daily spend circuit breaker with graceful degradation that ends in on-device models.
   - Anthropic's own monthly spend cap as the hard backstop.
   - No request is ever cut off mid-stream ("Hollis always finishes his thought").
4. **Load balancing is not needed.** Cloudflare anycast plus isolate autoscaling already does it, and Anthropic load-balances its own API. The only "balancing" left is provider/model fallback, plus optional weighted routing across replicas of a self-hosted model. Both are in-relay logic and need no paid load balancer.
5. **Cost per user is small on Haiku 5.5.**
   - Expected LLM cost is ~$0.23 (light), ~$0.51 (typical) and ~$1.82 (heavy) per user per month, with Haiku 5.5 as the default and Sonnet 5.5 for about 10–15% of turns.
   - If the day-1 eval picks Sonnet 5.5 as the paid default, the figures are $0.55 / $2.16 / $7.90.
   - Both fit the $9.99 Member price, but in the Sonnet-default case fair-use bucket sizing matters.

---

## 1. Verified platform facts

### 1.1 Cloudflare Workers (Free plan) — [V] https://developers.cloudflare.com/workers/platform/limits/

| Limit | Workers Free | Workers Paid | Relevance |
|---|---|---|---|
| Requests | **100,000/day**, resets 00:00 UTC; over the limit returns Error 1027 (fail-open or fail-closed per route) | No limit (10M/mo included, +$0.30/M) | Main capacity ceiling |
| CPU time per HTTP request | **10 ms** ("some built-in flexibility" for occasional overruns) | 30 s default, up to 5 min | Waiting on `fetch()` / KV / DO does **not** count as CPU |
| Duration (wall clock) per HTTP request | **No limit** while the client stays connected | Same | Long SSE streams are fine |
| `ctx.waitUntil()` after response/disconnect | up to 30 s | Same | Post-stream bookkeeping only |
| Subrequests | 50/request | 10,000 | We use 1–4 |
| Memory | 128 MB per isolate | Same | Stream, never buffer |
| Response body size | No enforced limit | Same | |
| Runtime updates | In-flight streams get up to 20 min grace | Same | Client must handle a rare drop |
| Cron triggers | 5/account | 1,000 | Enough for housekeeping |

- "There is no hard limit on duration for HTTP-triggered Workers. As long as the client remains connected, the Worker can continue processing, making subrequests, and streaming a response body." [V, limits page]
- Pricing page [V] https://developers.cloudflare.com/workers/platform/pricing/:
  - KV, D1, Durable Objects (SQLite) and Queues (10k ops/day) are all usable on Free.
  - Workers Logs on Free: 0.5 GB/day ingestion, 7-day retention [V] https://developers.cloudflare.com/observability/pricing/
- Secrets are encrypted bindings set with `wrangler secret put` [V] https://developers.cloudflare.com/workers/configuration/secrets/
  - The `CLAUDE.md` rule says the founder sets secrets via `supabase secrets set` / `eas env`. For a Worker it would be `wrangler secret put`. **Orchestrator: propose this edit to CLAUDE.md.**

### 1.2 Durable Objects on the Free plan — [V] https://developers.cloudflare.com/durable-objects/platform/pricing/ and /limits/

- "Durable Objects are available both on Workers Free and Workers Paid plans." **Free = SQLite-backed DOs only.**
- Free daily limits: **100,000 requests/day**, **13,000 GB-s/day** duration, **5M rows read/day**, **100,000 rows written/day**, 5 GB stored. Going over a limit makes that operation type fail with an error.
- Billing:
  - Duration is billed only while an object is active and not eligible for hibernation.
  - Pending I/O keeps it in memory for up to 15 min.
  - "Every RPC method call on a Durable Objects stub is its own RPC session and therefore a single billed request", while calls on a returned `RpcTarget` stub are free within that session.
- Each object has a soft limit of 1,000 req/s. The number of objects is unlimited.
- Design consequences:
  - **Never proxy the stream through a DO.** A 20 s stream × 128 MB is 2.56 GB-s, which caps us at ~5k turns/day.
  - Keep DO calls short (a few ms) and use **one DO call per turn** (§4.4).

### 1.3 Workers KV on Free — [V] https://developers.cloudflare.com/kv/platform/limits/

- 100,000 reads/day, **1,000 writes/day**, 1 write/s per key, eventually consistent.
- **KV is unsuitable for counters.** Use it only for rarely-changing config, such as the route table or the breaker level written by cron.

### 1.4 Workers Rate Limiting binding — [V] https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ (GA 2025-09-19, [V] https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/)

- Configured in `wrangler` as `ratelimits: [{name, namespace_id, simple: {limit, period}}]`.
- **`period` must be 10 or 60 s.** `limit({key, delta})` supports weighted calls.
- "Rate limits are approximate and apply separately in each Cloudflare location", counts are eventually consistent, and **"For a strict limit across locations ... implement a rate limiter with Durable Objects."**
- Price and plan:
  - No separate price is listed anywhere in the docs. Availability on the Free plan is **[UNVERIFIED]**.
  - One open third-party report (GitHub, 2026-11-29) says the binding "accepted but not enforced on Free": https://github.com/joiha-steven/plumblog/issues/197
  - **Treat the binding as a best-effort pre-filter only. Never rely on it for money.** Spike: deploy to the Free account and hammer it.

### 1.5 Supabase Edge Functions (comparison) — [V]

| | Supabase Free | Source |
|---|---|---|
| Invocations | 500,000/month (~16.6k/day) | https://supabase.com/docs/guides/functions/pricing |
| Wall clock per worker | **150 s** (Pro 400 s); request idle timeout 150 s | https://supabase.com/docs/guides/functions/limits |
| CPU per worker | 2 s (much more than CF's 10 ms) | same |
| Memory | 256 MB | same |
| Egress | **5 GB/month** (SSE bodies count) | https://supabase.com/docs/guides/platform/billing-on-supabase |
| Inactivity | "We may pause applications on the Free Plan that exhibit low activity in a 7-day period" | https://supabase.com/docs/guides/deployment/going-into-prod |

- Verdict: Supabase's only advantage is CPU headroom. Its drawbacks for a relay:
  - ~6× fewer requests.
  - An egress cap of ~100k turns/month at ~50 KB per streamed turn.
  - A hard 150 s stream cap.
  - Pause risk.
  - Counters in a single-region Postgres, which adds round-trip time to TTFT.
- **Supabase is not justified for the relay.** Local-first also removes the server-side memory DB, so whether Supabase is needed at all is a question for the data-platform research, not this one.

### 1.6 Anthropic API facts that drive the relay

**Pricing** [V] https://platform.claude.com/docs/en/about-claude/pricing (per MTok)

| Model | Input | 5m cache write | 1h cache write | Cache hit | Output |
|---|---|---|---|---|---|
| Claude Haiku 5.5 (prompt ≤100k tokens) | $0.10 | $0.125 | $0.20 | **$0.01** | $0.50 |
| Claude Haiku 5.5 (prompt >100k tokens) | $0.50 | $0.625 | $1.00 | $0.05 | $2.50 |
| Claude Sonnet 5.5 | $2.00 | $2.50 | $4.00 | **$0.10** (0.05×) | $10.00 |
| Claude Opus 5.5 | $4.00 | $5.00 | $8.00 | $0.20 | $20.00 |

- `inference_geo: "us"` adds a 1.1× multiplier on 4.6+ models.
- Batch API is −50%. It is not used for user content (see §6).

**Prompt caching** [V] https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- Prefix match; up to 4 breakpoints; a 20-block lookback.
- **Minimum cacheable prefix is 512 tokens on Haiku 5.5 / Sonnet 5.5 / Opus 5.5.**
- Caches are isolated per **workspace** on the Claude API. Every user in the same workspace therefore shares the cache for an identical prefix.
- Writes cost 1.25× (5 min) or 2× (1 h). A read refreshes the TTL.
- Prompt caching is ZDR-eligible: "KV cache representations and cryptographic hashes are held in memory for the cache TTL."
- Cache reads do **not** count toward ITPM [V] https://platform.claude.com/docs/en/api/rate-limits

**Rate limits** [V] same page
- Start tier: Haiku 5.5 and Sonnet 5.5 each get **4,000 RPM, 2M ITPM, 400k OTPM**. That is far above Slowglass's needs.
- **Monthly spend caps by tier: Start $500, Build $1,000, Scale $200,000.** At the cap, the API returns 429 `rate_limit_error` with `error.details.error_code = "enforced_spend_limit_reached"` and **no `retry-after`**, until the 1st of the next month.
  - This is both the hard backstop and a launch risk. Raise the tier before it bites.
- The API itself rate-limits with a token bucket. Response headers `anthropic-ratelimit-*-remaining` and `retry-after` are available.

**Errors and retries** [V] https://platform.claude.com/docs/en/api/errors
- Status codes:
  - 429 `rate_limit_error`.
  - 500 `api_error` — honor `x-should-retry: false`.
  - 504 `timeout_error`.
  - **529 `overloaded_error`** — "can occur when the API experiences high traffic across all users".
  - 413 `request_too_large` — Cloudflare returns this before the request reaches the API servers.
- SDK retry rules: follow `x-should-retry`. Otherwise retry connection errors, timeouts, 408, 409, 429 and ≥500. Wait `retry-after` if present, else exponential backoff from 0.5 to 8 s.
- **Errors after a 200 arrive as SSE `error` events.** They cannot be retried transparently.

**SDK runtime** [V] https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/README.md
- Supported runtimes include **Cloudflare Workers**, Deno and Node 20+. **"React Native is not supported at this time."**
- `APIPromise.asResponse()` / `.withResponse()` return the raw `Response` without consuming the body [V] in `src/core/api-promise.ts`.
- `maxRetries` defaults to 2. **Set it to 0 in the relay** so the relay owns the time budget and the fallback chain.

**`metadata.user_id`** [V] https://platform.claude.com/docs/en/api/messages/create.md
- "should be a uuid, hash value, or other opaque identifier. Anthropic may use this id to help detect abuse."
- Send `HMAC(server_secret, installId)` and never anything identifying.

**Server-side `fallbacks`** (beta `server-side-fallback-2026-07-01`)
- Covers **refusals** on Opus/Sonnet 5.5 only. Haiku 5.5 refusals have no server-side fallback (claude-api skill, model-migration guide).
- Overload fallback is the relay's job.

### 1.7 Anthropic data retention — [V] https://platform.claude.com/docs/en/manage-claude/api-and-data-retention

- The developer docs say: "Conversation content (your prompts and Claude's outputs) is not retained by default; the exception is Covered Models, which require 30-day retention."
  - Covered Models are Fable 5/5.1/5.2 and Mythos 5/5.1/5.2. **Slowglass must never route to them.**
- The Privacy Center is quoted by several 2026 third-party summaries as "we automatically delete inputs and outputs on our backend within 30 days" (e.g. https://humla.team/blog/anthropic-data-retention-policy). **The two statements conflict [UNVERIFIED which governs].**
  - The privacy policy should say **"retained by Anthropic for up to 30 days, not used for training"** until confirmed.
- **Legacy ZDR is by contract** ("contact the Anthropic sales team"; enabled per organization). Whether a solo founder can get it pre-launch is **[UNVERIFIED]**; ask once revenue exists.
- ZDR orgs can't call the API from browsers (CORS), which doesn't matter for us.
- With or without ZDR, flagged content may be retained up to **2 years** [V]. Disclose this in the policy.
- ZDR-ineligible features to **avoid** in the user path:
  - Batches, Files, code execution, Managed Agents.
  - **Message Threads**: "not ZDR eligible", held in memory ≤1 h [V] (claude-api skill `shared/message-threads.md`).
  - `web_search_20260209` / `web_fetch_20260209` unless `"allowed_callers": ["direct"]` [V].
- HIPAA readiness: self-serve BAA in the Console, but enabling it is **permanent** [V]. Slowglass is a wellness app and not a covered entity, so it is not needed. **Do not enable it casually.**

### 1.8 Device attestation

**Apple App Attest** [V]:
- Sources:
  - https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server
  - https://developer.apple.com/documentation/devicecheck/preparing-to-use-the-app-attest-service
  - https://developer.apple.com/documentation/devicecheck/assessing-fraud-risk
- Attestation is done **once per user per device** and calls Apple's servers.
- Server checks:
  - The x5c chain to the Apple App Attestation Root CA.
  - nonce = SHA256(authData ‖ SHA256(challenge)) matched to the credCert extension OID 1.2.840.113635.100.8.2.
  - RP ID hash = SHA256(TeamID.bundleID).
  - counter = 0.
  - aaguid = `appattestdevelop` or `appattest\0…`.
  - credentialId = key hash.
- **Assertions are generated locally, with no Apple call.** The server verifies them with the stored public key and a monotonic counter.
- The attestation receipt can be exchanged server-to-server for a **fraud metric**: the number of attested keys on the device over 30 days. This detects reinstall farming.
- Throttling: Apple asks for a gradual ramp ("no more than 10 million users per day per app"; "fewer than 100 request per second across all installations"). That is irrelevant at our scale.
- Not supported on the Simulator. Must degrade gracefully when `isSupported` is false.

**Google Play Integrity** [V]:
- Sources:
  - https://developer.android.com/google/play/integrity/overview
  - https://developer.android.com/google/play/integrity/standard
  - https://developer.android.com/google/play/integrity/classic
- **10,000 requests/day per app by default** (an increase can be requested). Standard requests take a few hundred ms and need a warm-up (≤5 warm-ups per app instance per minute).
- Standard tokens must be decrypted by Google: the server calls `decodeIntegrityToken` with a service account.
- `requestHash` (≤500 bytes) binds the token to request data.
- **Consequence:** we cannot attest every chat turn on Android. Attest at registration and on a daily refresh only. That uses one decode per Android DAU per day, so the default quota covers ~10k Android DAU before a quota request.

**Expo module** [V] https://docs.expo.dev/versions/latest/sdk/app-integrity/ (source on the `sdk-58` branch):
- Package: **`@expo/app-integrity`**.
- iOS methods: `isSupported`, `generateKeyAsync`, `attestKeyAsync(keyId, challenge)`, `generateAssertionAsync(keyId, data)`.
- Android methods: `prepareIntegrityTokenProviderAsync(cloudProjectNumber)`, `requestIntegrityCheckAsync(requestHash)`, `generateHardwareAttestedKeyAsync`, `getAttestationCertificateChainAsync`, `isHardwareAttestationSupportedAsync`.
- The blog called it **alpha** at SDK 54 (https://expo.dev/blog/expo-app-integrity). Its maturity at SDK 58 is [UNVERIFIED].
- **No Android "sign with Keystore key" method is exposed.** Per-request signing on Android would need a small local Expo module (v1.1 hardening).
- Reference server verification (Expo example): `node-app-attest` and `@googleapis/playintegrity`, at https://github.com/expo/examples/tree/master/with-app-integrity
  - Whether those libraries run on Workers (nodejs_compat) is [UNVERIFIED].
  - Fallback: implement CBOR + X.509 + WebCrypto ECDSA ourselves, or verify Play Integrity with a Google service-account JWT signed via WebCrypto RS256.

### 1.9 Self-hosted / alternative providers [V unless noted]

- **vLLM** serves both the OpenAI `/v1/chat/completions` and the **Anthropic `/v1/messages`** API (class `AnthropicServingMessages`). When streaming `/v1/messages` it forces `include_usage` [V] https://docs.vllm.ai/en/latest/api/vllm/entrypoints/anthropic/serving/
- **Ollama ≥ 0.14** is Anthropic Messages-compatible but supports only a subset: no prompt caching, `tool_choice`, `count_tokens` or streamed error events [V via search summary of docs.ollama.com/api/anthropic-compatibility and https://ollama.com/blog/claude]. It is also OpenAI-compatible.
- **Hugging Face TGI** "Messages API" is **OpenAI Chat Completions**-compatible at `/v1/chat/completions` with SSE streaming, ≥1.4.0 [V] https://huggingface.co/docs/text-generation-inference/en/messages_api
- **Two wire protocols, `anthropic-messages` and `openai-chat`, cover Claude, vLLM, Ollama, TGI, and most hosted APIs** (OpenAI, Together, Fireworks, Groq, Mistral, Gemini's OpenAI-compat endpoint [UNVERIFIED for Gemini today]).
- Exact usage counting on OpenAI-style streams needs `stream_options: {include_usage: true}` (send it only when `stream: true`) [V via the open-webui PR summary, https://github.com/open-webui/open-webui/pull/27293].

---

## 2. Measured CPU budget (why the relay can normalize streams on Free)

Method [M]: Node 24 / V8 on the dev machine. Script: `C:\tmp\relay\bench\bench.mjs`. Inputs: a synthetic 404-event Anthropic SSE stream (~48 KB, ~400 output tokens) in 256-byte chunks and a 40 KB request body. Workers run V8 too, but the hardware differs. **Treat these as order-of-magnitude numbers and confirm with `cpuTime` in Workers Logs.**

| Operation | Warm (JIT) | Cold (first call, new process) |
|---|---|---|
| Decode + `JSON.parse` every SSE event (full normalization input) | 0.26 ms | ~1.0–1.2 ms |
| `JSON.parse` 40 KB on-device-assembled request body | 0.02 ms | ~0.05 ms |
| Re-encode body (`JSON.stringify`) | 0.04 ms | ~0.1 ms |
| HMAC-SHA256 session-token check | 0.002 ms | — |
| ECDSA P-256 verify (App Attest assertion) | 0.08 ms | — |

- Conclusion: a typical turn costs ~1.5–3 ms of CPU. That covers validating the body, injecting the persona, encoding for the provider, normalizing ~400 events and hashing. It fits inside 10 ms with headroom.
- Very long outputs (4k tokens, ~4,000 events) could reach ~10 ms when cold.
- Mitigations:
  - Cap `max_tokens` per route (chat ≤ 1,024).
  - Batch-forward deltas: coalesce provider deltas into ≥32-byte or ≥30 ms frames, which also helps the RN UI.
  - Set an **alert at CPU p99 > 6 ms** and move to Workers Paid ($5/mo, 30 s CPU) if it trips.
- Attestation (CBOR + X.509 chain parse) is the heaviest operation. It runs **once per install**, and the Free plan's "flexibility" for occasional overruns covers it [UNVERIFIED how much]. Spike it on Free.

---

## 3. Architecture

```
 Device (local-first; owns all user data)                         Cloudflare (stateless)                     Upstreams
 ┌───────────────────────────────────────┐   HTTPS + SSE   ┌────────────────────────────────┐   ┌──────────────────────────┐
 │ companion-brain: assembles context    │ ──────────────► │ Worker "relay"                 │──►│ Anthropic /v1/messages   │
 │ (memory, history, working set, avoid) │                 │  1 auth: session token (HMAC)  │   │ (official SDK adapter)   │
 │ ModelProvider port                    │ ◄────────────── │  2 burst: RL binding (best-eff)│   ├──────────────────────────┤
 │  ├─ RelayProvider (hosted models)     │  normalized SSE │  3 quota: InstallDO.reserve()  │──►│ other hosted API          │
 │  ├─ AppleFoundationProvider (on-dev)  │  meta|delta|... │  4 policy+persona inject+encode│   │ (openai-chat adapter)     │
 │  ├─ GeminiNanoProvider (on-dev)       │                 │  5 route table → upstream       │   ├──────────────────────────┤
 │  └─ LlamaRnProvider (on-dev)          │                 │  6 retry/fallback pre-1st-byte  │──►│ self-hosted vLLM/Ollama/ │
 │ Outbox, continuation, quota receipts  │                 │  7 normalize → Slowglass SSE   │   │ TGI via CF Tunnel         │
 └───────────────────────────────────────┘                 │  8 usage → signed receipt       │   └──────────────────────────┘
                                                           │ DOs: InstallDO (per install),  │
                                                           │      SpendDO (per UTC day)     │
                                                           │ KV: route table, breaker level │
                                                           └────────────────────────────────┘
```

### 3.1 Why the relay is "smart" (encode + normalize) rather than a byte pipe

- **One stream protocol on the device.**
  - The app only knows the zod-typed Slowglass SSE union (`meta|mood|delta|safety|replace|quota|done|error`).
  - On-device providers emit the same union.
  - Adding or swapping a hosted provider is a relay-only change: an adapter module plus a config row. No app release is needed.
- **The persona prefix is injected by the relay, not sent by the client.**
  - (a) It is byte-identical for all users, so a **single shared cache entry per model per workspace** serves the whole fleet. The 3k-token persona costs $0.01/MTok on reads on Haiku.
  - (b) A stolen token can't turn the relay into a generic Claude proxy with arbitrary system prompts (it is still bounded by buckets).
  - (c) Persona versioning and the Same Friend Pledge pinning become server-config, selected by `personaVersion` in the request.
- **The official Anthropic SDK can't run in React Native, so the Claude adapter has to live server-side anyway.**
- CPU cost is ~1–3 ms per turn (§2).

### 3.2 The `ModelProvider` port (proposal for `packages/core` — orchestrator-owned contract)

```ts
// packages/contracts (zod) – provider-neutral request; NO provider fields leak in
type ModelRequest = {
  route: RouteId;                 // e.g. "chat.default", "chat.sensitive", "extract.memory", "letter.sunday"
  personaVersion: string;         // selects relay-held, cache-stable prefix (system + tools) for that provider
  messages: NeutralMessage[];     // assembled on device; byte-stable rendering of past turns (cache!)
  output?: { schema?: JsonSchemaRef; maxTokens?: number }; // capped by route policy
  continuation?: { partialText: string; turnId: string };  // "finish his thought" after a drop
  clientTurnId: string;           // idempotency
};

type Capabilities = {             // descriptor per (provider, model)
  streaming: boolean; tools: 'none'|'client'|'strict'; vision: boolean; structuredOutput: boolean;
  promptCaching: 'none'|'prefix'|'auto'; contextTokens: number; maxOutputTokens: number;
  thinking: 'none'|'adaptive'|'always'; refusalSignal: boolean; onDevice: boolean;
};

type ModelEvent =                 // normalized stream (same union the SSE contract serializes)
  | { t:'meta'; provider:string; model:string; route:RouteId; turnId:string }
  | { t:'delta'; text:string }
  | { t:'tool_call'; id:string; name:string; input:unknown }        // validated vs schema before use
  | { t:'safety'; kind:'refusal'|'crisis'; category?:string }
  | { t:'usage'; inTok:number; cacheRead:number; cacheWrite:number; outTok:number; costMicroUsd:number }
  | { t:'quota'; receipt:string /* HMAC-signed */; level:BreakerLevel }
  | { t:'done'; stop:'end'|'max_tokens'|'refusal'|'tool_use' }
  | { t:'error'; error: ModelError };

type ModelError =                 // typed taxonomy (Result<T, ModelError> at boundaries)
  | { kind:'rate_limited'; retryAfterMs?:number; scope:'install'|'global'|'upstream' }
  | { kind:'overloaded'; upstream:string } | { kind:'spend_cap' } | { kind:'timeout'; phase:'ttfb'|'stream' }
  | { kind:'bad_request'; detail:string } | { kind:'auth' } | { kind:'unavailable' } | { kind:'stream_dropped' };

interface ModelProvider {
  readonly id: string;
  capabilities(model: string): Capabilities;
  stream(req: ModelRequest, signal: AbortSignal): AsyncIterable<ModelEvent>;
}
// Relay-side adapters additionally split into two pure halves (unit-testable with fixtures):
interface WireAdapter { encode(req: PolicyCheckedRequest, prefix: PersonaPrefix): UpstreamRequest;
                        decode(chunk: Uint8Array, state: DecodeState): ModelEvent[]; } // O(bytes) streaming parser
```

Rules:
- **Per-provider prompt formatting lives only in `encode`.** Examples: Anthropic `system` + `cache_control` versus OpenAI `role:"system"`; tool schema dialects; thinking flags.
- `decode` is an incremental SSE parser. It runs in O(n) time over the stream bytes with O(1) carry state (the partial-line buffer is bounded by the max event size).
- The route table is config: KV + a typed default in code.
  - Example: `chat.default → [{provider:'anthropic', model:'claude-haiku-5-5', effort:'low'}, {provider:'anthropic', model:'claude-sonnet-5-5'}, {provider:'selfhost', model:'hollis-ft-v1'}, {provider:'on-device'}]`
  - **Swapping a model = editing the route + passing the eval gate** (W6 `gate.ts` runs the suites against the candidate route before the KV write is allowed).
- Self-hosted fine-tuned model:
  - Expose it on vLLM (Anthropic or OpenAI wire) behind a **Cloudflare Tunnel** (free) so there is no public IP. Authenticate with a relay-only bearer secret (vLLM `--api-key`).
  - Multiple GPU replicas get **in-relay weighted selection with per-upstream health** (a circuit breaker in isolate memory: open after 3 consecutive failures, half-open after 30 s). That replaces a paid load balancer.

---

## 4. Abuse protection without accounts

### 4.1 Identity: the attested install

- **iOS registration:**
  1. `generateKeyAsync()`.
  2. `GET /v1/challenge` returns a stateless challenge = `base64url(ts ‖ rand ‖ HMAC(k, ts‖rand))`, valid 5 min.
  3. `attestKeyAsync(keyId, challenge)`, then `POST /v1/register`.
  4. The relay verifies per Apple's steps (§1.8) and creates `InstallDO(id = SHA256(pubKey))` holding `{pubKey, counter, env, createdAt, tier, bucket}`.
  5. It returns an install ID plus a **session token** = HMAC-signed `{iid, exp: +24h, lvl}`.
- **Android registration:**
  1. The app generates an install ID.
  2. Optionally `generateHardwareAttestedKeyAsync`.
  3. `requestIntegrityCheckAsync(requestHash = SHA256(iid ‖ challenge))`, then `POST /v1/register`.
  4. The relay calls `decodeIntegrityToken`, checks `requestHash`, package name and certificate digest, `appRecognitionVerdict=PLAY_RECOGNIZED`, `deviceRecognitionVerdict ⊇ MEETS_DEVICE_INTEGRITY`, and `licensingVerdict`.
  5. It creates the InstallDO and returns a 24 h session token.
- **Refresh:**
  - iOS: refresh with an **assertion** (`generateAssertionAsync`). This is local and costs no Apple call. Consider asserting **every chat request** too: an ECDSA verify is 0.08 ms and the counter lives in the InstallDO we already call.
  - Android: refresh daily with a new Play Integrity token (1 decode/DAU/day).
- **Unsupported or failed attestation** (old devices, emulators, sideloads, custom ROMs): register into a **"probation" tier** rather than blocking. It gets a smaller bucket and no Sonnet routes, and it keeps the crisis card and on-device models. Real users are never locked out (user freedom). Scripts get little value.
- **Reinstall farming:**
  - iOS: periodically pull the App Attest fraud metric (keys per device over 30 days). If > N, give the probation tier.
  - Android: device-level signals beyond the basic verdicts [UNVERIFIED — check Play Integrity "device recall" availability].
  - New installs get a **24 h warm-up bucket** that is still generous enough for onboarding (~40 turns).
- **Privacy:**
  - The install ID is random or key-derived and is not linked to a person.
  - The relay stores only `{iid hash, pubKey, counters, bucket, tier, timestamps}`.
  - **No message content is ever written.**
  - Deleting the app plus a "Forget this device" call wipes the InstallDO. Also set a DO alarm to self-delete after 90 days of inactivity.

### 4.2 Request admission (hot path, per turn)

1. Verify the session token by HMAC. O(1). Reject 401 with a typed `auth` error; the app then re-registers silently.
2. `RL_INSTALL.limit({key: iid})`, for example 20 per 10 s, and `RL_IP.limit({key: cf-connecting-ip})` on `/register` and `/challenge`, for example 10 per 60 s. These are best-effort pre-filters.
3. `InstallDO.reserve({estMicroUsd, prevReceipt?})`. This is **the only DO call per turn** (§4.4).
4. Route-policy check: model allowlist, `max_tokens` cap, no server tools, tool names on an allowlist, a body size cap (~256 KB), `personaVersion` exists.
5. Stream (§5). Emit a signed `quota` receipt at `done`.

### 4.3 Per-install token bucket (cost-denominated)

Data structure: per-install `{tokens: int64 µUSD, ts: ms}` in InstallDO SQLite. One row, O(1) space per install.

```
refill(now): tokens = min(CAP, tokens + (now - ts) * RATE); ts = now        // O(1)
reserve(est): refill(now); if tokens <= 0 → reject (soft-landing, retryAfter = -tokens / RATE)
              else tokens -= est   // may go NEGATIVE: an admitted turn always completes ("debt"), never cut mid-stream
apply(receipt): if receipt.turnId not in last-K set (ring buffer, K=8): tokens += receipt.est - receipt.actual
```

- Time per operation is O(1). Space per install is O(1) plus a K=8 ring of recent turn IDs for idempotent refunds.
- Units are micro-dollars, so a Sonnet turn "costs" ~18× a Haiku turn automatically. Long prompts cost more. No model-specific rules are needed.
- `est = inTokEstimate × inPrice + maxTokens × outPrice`, where `inTokEstimate = bodyBytes / 4`, a cheap upper bound for English. This over-reserves; the receipt refunds the difference.
- **Proposed defaults** (abuse limits, set ~10× above heavy real use; the product's own free-tier "ink-well" meter is separate, user-facing and signed by the same receipts):

| Tier | CAP (burst) | RATE (sustained) | ≈ Haiku turns | ≈ Sonnet turns |
|---|---|---|---|---|
| Member | $0.30 | $0.30/day | ~900 burst / ~900 per day | ~50 |
| Free / preview | $0.10 | $0.10/day | ~300 / day | ~17 |
| Probation (unattested, first 24 h) | $0.03 | $0.03/day | ~90 / day | 0 (Sonnet off) |

- **Crisis/safety turns are exempt.** They never debit and are never refused.
- A rejected turn gets a gentle in-character "ink is drying" card with a time, never an error mid-conversation. If the bucket empties during a turn, that turn still completes (debt).

### 4.4 One DO request per turn: signed usage receipts

- The naive design calls `reserve()` before the stream and `settle()` after it: 2 DO requests and 2 row writes per turn. On Free that halves capacity.
- Instead, at `done` the relay emits `quota.receipt = HMAC(k, {iid, turnId, est, actual, ts})`. The client sends it with its *next* request, and `reserve()` applies the refund idempotently through the ring buffer.
- A client that withholds receipts only loses its own refunds. Incentives are correct and forgery is impossible.
- Result: **1 DO request and 1 row write per turn.**

### 4.5 Global daily spend circuit breaker (no extra per-turn request)

- Each isolate keeps a module-scope accumulator of `costMicroUsd` from `usage` events.
- It flushes to `SpendDO("2026-12-06")` when the accumulator is ≥ $0.05 or ≥ 60 s have passed with unflushed spend. A flush therefore happens about once per ~150 Haiku turns or once per active-isolate-minute.
- The flush response returns the day's total, and the isolate caches `BreakerLevel` until its next flush.
- Isolate eviction loses at most ~60 s of accounting. That is acceptable for a breaker.
- Levels (thresholds relative to `DAILY_BUDGET`, a config value):

| Level | Trigger | Behaviour (never aborts an in-flight stream) |
|---|---|---|
| L0 | < 70% | Normal |
| L1 | ≥ 70% | Non-safety Sonnet routes go to Haiku; Sunday Letter drafts deferred; `max_tokens` trimmed 25% |
| L2 | ≥ 100% | Members stay on Haiku. Free/probation new sessions use the **on-device provider** if available (Apple Foundation Models / Gemini Nano / llama.rn), else an in-character "Hollis is dozing in the sun; back at 7:00" card |
| L3 | ≥ 150%, or upstream `enforced_spend_limit_reached` | Hosted models off for everyone except safety classification; on-device only; crisis card always (it is offline-capable already) |

- Hard backstops outside our code:
  - (a) Anthropic Console **monthly spend limit** per workspace (dev and prod separate), set to ~2× forecast.
  - (b) The tier's spend cap (§1.6).
- **Do not put an Admin API key in the Worker** to poll Anthropic's Usage & Cost API. The blast radius is too large. Use Console email alerts instead.

---

## 5. Streaming, retries and fallback

### 5.1 SSE through the Worker

- Flow: `fetch` upstream (SDK `messages.create({stream:true}).asResponse()` for Claude), then `body.pipeThrough(new TransformStream(decodeNormalizeEncode))`, then `new Response(readable, {headers:{'content-type':'text/event-stream','cache-control':'no-cache, no-transform'}})`.
  - Streaming is supported with no duration limit while the client is connected [V].
  - **Spike [UNVERIFIED]:** confirm that no compression or buffering is applied to `text/event-stream` on `*.workers.dev` or a custom domain. This belongs with the plan's existing "expo/fetch SSE on Android release APK" spike.
- **Client disconnect → abort upstream** (`AbortSignal` from `request.signal`). This saves money. Whether Anthropic bills only tokens generated before the abort is [UNVERIFIED]; assume yes.
- **"Hollis always finishes his thought"** after a drop:
  - The app keeps the partial text in its local DB and sends `continuation: {partialText, turnId}`.
  - The relay's `encode` renders it as a provider-appropriate instruction, because assistant **prefill returns a 400 on 4.6+ models** [V, claude-api skill]. For Anthropic this is a mid-conversation `role:"system"` note, e.g. "The previous reply was interrupted after: «…». Continue seamlessly; do not repeat."
  - The UI stitches the text.
  - No server-side resume buffer is needed. That keeps the relay stateless and content-free.
  - Option for v1.1 if continuations feel seamy: an encrypted 5-min resume buffer in the InstallDO, encrypted with a per-turn key the client supplies and never stored.

### 5.2 Retry and fallback policy (state machine per turn)

- The TTFT budget is p95 < 1.2 s on Haiku (plan). **Only retry before the first byte**, inside a **3 s total pre-first-byte budget**.

| Upstream signal | Action |
|---|---|
| 429 with `retry-after` ≤ 1 s | Wait `retry-after` + jitter, retry the same model once |
| 429 with `retry-after` > 1 s, or none (not spend cap) | Fall back to the next route entry immediately |
| 429 with `error_code = enforced_spend_limit_reached` | **No retry.** Set global breaker to L3; fall back to on-device; page the founder |
| 529 `overloaded_error` | Full-jitter backoff `sleep = rand(0, min(800ms, 200ms·2^n))`, 1 retry, then fall back (Haiku 5.5 → Sonnet 5.5 → self-host/other provider → on-device) |
| 500 / 504, or connect timeout (TTFB > 2.5 s) | Respect `x-should-retry:false`; else 1 jittered retry, then fall back |
| 400 / 413 / 401 / 403 | **No retry.** Typed `bad_request` / `auth`; alert (it's a bug or a key problem) |
| SSE `error` event mid-stream (e.g. `overloaded_error`) | Can't retry transparently. Emit `error{stream_dropped}` with partial preserved; client offers "continue", which sends a `continuation` request on the fallback route |
| `stop_reason: "refusal"` (Sonnet/Opus 5.5) | Use beta server-side `fallbacks: "default"` where the model supports it; else emit `safety{refusal}`, which the brain handles via the plan's `replace` + escalate rule. Haiku 5.5 has no server-side refusal fallback |

- Per-upstream circuit breaker in isolate memory: after ≥5 failures in 30 s, skip that upstream for 30 s (half-open probe). This stops thundering retries during an Anthropic incident.
- Caveat: caches are model-scoped, so a fallback turn on another model pays a cold write once (~$0.011 to move a 4.5k-token context onto Sonnet). That is acceptable and much rarer than normal turns.
- The SDK's own `maxRetries` is **0** in the relay. Retries live in one tested policy module (`retryPolicy.ts`, pure, injected clock and RNG for deterministic tests).

---

## 6. Prompt caching when context is assembled on-device

Cache layout (Anthropic `encode`):
1. `tools` (fixed set, deterministic order).
2. `system` = relay-held persona prefix → **breakpoint 1, `ttl:"1h"`**. Shared by all users in the workspace. 3k tokens.
3. First user message = per-user stable block (Field Notes snapshot, Temperament, House Rules), rendered deterministically on the device with sorted keys and stable IDs → **breakpoint 2 (5 m)**.
4. Prior turns, replayed byte-identically from the local DB (the plan's "persist the exact rendered user turn" rule now lives on the device).
5. New turn = user text + tagged working-set memory + avoid list → covered by the top-level **automatic caching** breakpoint (5 m) so the next turn reads it.

Other rules:
- Volatile values such as the local time go **after** the last breakpoint, in the new turn only.
- Under 20 blocks are added per turn, so the 20-block lookback is safe. Keep each turn to 2 blocks.
- Changing effort or thinking mid-conversation invalidates the messages cache [V, claude-api skill]. Keep them fixed per route and session. Escalation to Sonnet is a new cache namespace by design.
- A device-side **cache-stability test** belongs to W3: rendering the same history twice must give byte-identical JSON, plus a relay integration test that asserts `cache_read_input_tokens > 0` on turn 2.
- The relay logs (content-free) `cache_read/creation` ratios. Alert if the hit rate drops >20% (already in the plan).
- **Do not use Message Threads, Batches or the Files API for user content** (retention, §1.7).
- Background jobs (memory extraction, Sunday Letter) are now **client-initiated** turns through the same relay, because the device holds the data. They use their own routes and lower priority, and the breaker sheds them first.

---

## 7. Is load balancing needed?

**No dedicated load balancer.**
- Client → relay: Cloudflare anycast sends each request to a nearby PoP. Workers spin up isolates automatically ("There is no general limit on requests per second" [V]). There are no servers to balance.
- Relay → Anthropic: a single global endpoint with its own load balancing. Anthropic's edge is itself behind Cloudflare (the 413 is "returned by Cloudflare before the request reaches the API servers" [V]), so Worker→API hops are short.
- State:
  - Per-install DOs spread naturally: unlimited objects, ~1,000 rps soft limit per object, and one install can't come near that.
  - SpendDO receives only one flush per isolate-minute.
- **Where "balancing" does exist:**
  - (a) The model/provider fallback chain (§5.2).
  - (b) Weighted, health-checked selection among self-hosted GPU replicas inside the relay (§3.2).
  - (c) Optionally splitting traffic across two Anthropic **workspaces**. Not recommended: caches are per workspace, so splitting halves the cache hit rate.
- Cloudflare's paid Load Balancing product (~$5/mo+) is unnecessary.

---

## 8. Cost model and free-tier headroom

### 8.1 Assumptions

- Persona prefix 3,000 tokens (shared, 1 h cache).
- Per-user block 1,500 tokens.
- Average in-session history 3,000 tokens.
- New tail 800 tokens per turn (written to the 5 m cache).
- Output 300 tokens including low-effort thinking.
- Session start writes 2,000 tokens.
- Escalation re-writes 4,500 tokens on Sonnet.
- Extraction per session: 4k in / 400 out on Haiku, uncached.
- Sunday Letter: 12k in / 900 out on Sonnet, 4.3 per month.
- Proactive notes: 2k / 150 on Haiku.

Script: `C:\tmp\relay\bench\cost.py`. Prices from §1.6.

| Unit | Cost |
|---|---|
| Haiku 5.5 warm turn | $0.000325 |
| Sonnet 5.5 warm turn | $0.00575 |
| Haiku → Sonnet escalation (cold write) | $0.01125 |
| Memory extraction (per session) | $0.0006 |
| Sunday Letter (Sonnet) | $0.033 |
| Fleet-wide persona 1 h writes | ~$0.43/mo Haiku, ~$8.64/mo Sonnet (only if traffic has >5 min gaps all day) |

| Profile (per user per month) | Turns | Sessions | Sonnet share | **Haiku-default total** | Sonnet-default total |
|---|---|---|---|---|---|
| Light | 60 | 10 | 10% | **$0.23** | $0.55 |
| Typical | 300 | 50 | 10% | **$0.51** | $2.16 |
| Heavy | 1,200 | 150 | 15% | **$1.82** | $7.90 |

- With `inference_geo:"us"` add 10%. Global routing is the default and costs no extra.
- At $9.99/mo, the store cut is 15% under the Small Business Program, leaving $8.49. LLM cost of goods is ~3–21% on Haiku-default and 6–93% on Sonnet-default (heavy).
  - **Recommendation for W3's day-1 eval:** judge it on cost per retained user, as the plan says.
  - If Sonnet wins on quality, keep Haiku for proactive, extraction and simple turns, and size the Member bucket so the 99th-percentile user is still never limited.
- Free/preview users cost the same per turn. A 7-day preview at typical usage costs ~$0.12.

### 8.2 Cloudflare Free headroom (per day, resets 00:00 UTC)

| Turns/DAU/day | Worker req/DAU | Max DAU (100k Worker req) | DO req/DAU | Max DAU (100k DO req; 100k rows) |
|---|---|---|---|---|
| 5 | 8 | ~12,500 | 6 | ~16,600 |
| 10 | 13 | **~7,700** | 11 | ~9,000 |
| 20 | 23 | ~4,300 | 21 | ~4,700 |

- A DAU is assumed to make, beyond its turns, 1 token refresh, 1 config/bootstrap call and 1 background job. Android refreshes also use 1 Play Integrity decode per DAU per day (10k/day default quota).
- DO duration is negligible because calls are millisecond-short.
- **The binding constraint is Worker requests, at ~4–12k DAU.**
- Upgrade trigger: 60% of any daily Free limit on 3 consecutive days, or relay CPU p99 > 6 ms.
- On Workers Paid at 10k DAU × 13 req × 30 days = 3.9M requests (inside 10M included). DO requests ≈ 3.3M, i.e. 2.3M over the included 1M ≈ $0.35. CPU ≈ 12M ms (inside 30M). **About $5.35 per month in total**, by then paid for many times over by subscriptions.
- Free-tier traps to remember:
  - Going over the daily limit fails hard (Error 1027 / DO op errors). Set **fail-closed** and have the app treat it as `unavailable`, which switches to the on-device provider or a resting card.
  - Usage resets at 00:00 UTC, which is 4–7 pm US Pacific. A US evening peak straddles the reset.

---

## 9. Privacy posture of the relay

- Data at rest server-side: InstallDO (key hash, public key, counters, bucket, tier, timestamps) and SpendDO (daily totals). **No prompts, no outputs, no memory, no health data.**
- In transit, Cloudflare terminates TLS and sees plaintext in isolate memory, and so does Anthropic. Name both as processors in the privacy policy and in the consent screen (Apple 5.1.2(i) requires naming Anthropic; plan item).
- Logging rules:
  - Structured, content-free fields only: route, model, provider, status, ttfbMs, cpuMs, token counts, cost, breaker level, hashed iid prefix.
  - Never log bodies or headers.
  - Sample at 10%.
  - Whether Workers invocation logs capture request headers is [UNVERIFIED]. Disable `invocation_logs` if they do, and keep custom logs only.
  - The plan's privacy canary test should run against the relay too: send a canary string and assert it never appears in Workers Logs or Sentry.
- `metadata.user_id = HMAC(k, iid)` gives Anthropic abuse detection without identity.
- Self-hosted model traffic goes through Cloudflare Tunnel. The founder's GPU box becomes a processor too, so document its retention (vLLM logs off: `--disable-log-requests` [UNVERIFIED flag name for the current vLLM]).

---

## 10. Risks and open items

| # | Item | Status |
|---|---|---|
| R1 | Rate Limiting binding enforcement on the Free plan | [UNVERIFIED]; one report says it is not enforced. Pre-filter only; spike |
| R2 | App Attest CBOR/X.509 verify CPU on a cold Free isolate | [UNVERIFIED]; spike; worst case do registration on Paid or in a DO (DO CPU limit 30 s [V]) |
| R3 | `@expo/app-integrity` maturity (alpha at SDK 54) and Android Keystore signing gap | [UNVERIFIED] / [V] gap |
| R4 | Anthropic default retention: docs say "not retained by default" vs Privacy Center "within 30 days" | Conflict; policy text says "up to 30 days" |
| R5 | ZDR availability for a small developer | [UNVERIFIED]; contact sales post-launch |
| R6 | SSE buffering/compression on Cloudflare for `text/event-stream` and on Android `expo/fetch` | [UNVERIFIED]; M0 spike |
| R7 | Billing for tokens generated before a client abort | [UNVERIFIED] |
| R8 | Start-tier $500/month spend cap reached at ~1,000 typical users (Haiku) or ~230 (Sonnet-default) | [V] cap; **raise the tier before launch** |
| R9 | 00:00 UTC Free reset falls in US evening peak | [V]; monitor |
| R10 | Play Integrity 10k/day default quota | [V]; request an increase at ~6k Android DAU |
| R11 | Play Integrity "device recall" for reinstall farming | [UNVERIFIED] |

---

## 11. Recommendations by owner (proposals; frozen interfaces are the orchestrator's)

- **Orchestrator (frozen interfaces):**
  - Replace `supabase/functions/chat` in the plan with a `relay/` Cloudflare Worker package (wrangler config, DO classes `InstallDO` and `SpendDO`, KV `ROUTES`).
  - Add `ModelRequest`, `ModelEvent`, `ModelError`, `Capabilities` and `BreakerLevel` to `packages/contracts`, and the `ModelProvider` port to `packages/core`.
  - Change the CLAUDE.md secrets line to include `wrangler secret put`.
  - CI: add `wrangler deploy --dry-run` and Miniflare/`@cloudflare/vitest-pool-workers` tests [UNVERIFIED package name — check Context7 at build time].
- **W3 (AI brain):**
  - Relay adapters: `anthropic` (official SDK, `maxRetries:0`, `.asResponse()`) and `openai-chat` (self-hosted, other providers).
  - `retryPolicy.ts` and the per-upstream circuit breaker.
  - Persona-prefix injection with 1 h cache.
  - Continuation rendering and the cache-stability tests.
  - Fixture provider (`LLM_MODE=fixture`) as a relay adapter, so E2E is deterministic.
- **W4 / W5 (mobile, money):**
  - `@expo/app-integrity` registration and refresh.
  - Quota-receipt plumbing and the probation UX.
  - On-device providers behind the same port.
  - Entitlement-to-tier mapping: verify StoreKit 2 / Play purchase tokens or RevenueCat on the relay, cached in InstallDO for 1 h [UNVERIFIED approach; W5 decides].
- **W6 (quality):**
  - Load test with k6 or the `wrangler dev` equivalent at 10× the expected peak.
  - Chaos suite: 429/529/500/mid-stream error/abort/spend-cap fixtures.
  - Eval-gated route swaps (a route KV write requires a passing `gate.ts` run ID).
  - Privacy canary on relay logs.

---

## Sources (all fetched 2026-12-06 unless noted)

- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/
- Durable Objects limits: https://developers.cloudflare.com/durable-objects/platform/limits/
- Workers KV limits: https://developers.cloudflare.com/kv/platform/limits/
- Workers Rate Limiting binding: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- Rate Limiting GA: https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/
- Free-plan enforcement report (third party): https://github.com/joiha-steven/plumblog/issues/197
- Cloudflare observability pricing: https://developers.cloudflare.com/observability/pricing/
- Workers secrets: https://developers.cloudflare.com/workers/configuration/secrets/
- Supabase Edge Functions limits: https://supabase.com/docs/guides/functions/limits
- Supabase Edge Functions pricing: https://supabase.com/docs/guides/functions/pricing
- Supabase billing: https://supabase.com/docs/guides/platform/billing-on-supabase
- Supabase going into production: https://supabase.com/docs/guides/deployment/going-into-prod
- Anthropic pricing: https://platform.claude.com/docs/en/about-claude/pricing
- Anthropic prompt caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- Anthropic rate limits: https://platform.claude.com/docs/en/api/rate-limits
- Anthropic errors: https://platform.claude.com/docs/en/api/errors
- Anthropic data retention: https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
- Anthropic Messages create: https://platform.claude.com/docs/en/api/messages/create
- Anthropic TypeScript SDK: https://github.com/anthropics/anthropic-sdk-typescript (README; `src/core/api-promise.ts`)
- Third-party retention summary: https://humla.team/blog/anthropic-data-retention-policy
- Apple, validating apps: https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server
- Apple, preparing to use App Attest: https://developer.apple.com/documentation/devicecheck/preparing-to-use-the-app-attest-service
- Apple, assessing fraud risk: https://developer.apple.com/documentation/devicecheck/assessing-fraud-risk
- Play Integrity overview: https://developer.android.com/google/play/integrity/overview
- Play Integrity standard requests: https://developer.android.com/google/play/integrity/standard
- Play Integrity classic requests: https://developer.android.com/google/play/integrity/classic
- Expo App Integrity docs: https://docs.expo.dev/versions/latest/sdk/app-integrity/
- Expo App Integrity blog: https://expo.dev/blog/expo-app-integrity
- Expo example: https://github.com/expo/examples/tree/master/with-app-integrity
- vLLM Anthropic serving: https://docs.vllm.ai/en/latest/api/vllm/entrypoints/anthropic/serving/
- Ollama + Anthropic API: https://ollama.com/blog/claude
- Ollama API docs: https://docs.ollama.com/api/introduction
- TGI Messages API: https://huggingface.co/docs/text-generation-inference/en/messages_api
- Open WebUI usage PR: https://github.com/open-webui/open-webui/pull/27293
- Local measurements: `C:\tmp\relay\bench\bench.mjs` (CPU) and `C:\tmp\relay\bench\cost.py` (cost and headroom)
