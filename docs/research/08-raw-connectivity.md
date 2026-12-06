# 08-raw — Connectivity resilience: offline-first chat, flaky networks, friendly failure

Status: **raw research note** (input to a future SPEC for connectivity and to the guardrails/error-copy work). Date: 2026-12-06.
Scope: founder requirement **B** (connectivity resilience) in full, the connectivity half of requirement **C** (friendly error messages), and only the touch points with requirement **A** (guardrails) that change the chat-turn state machine.
Inputs read: `docs/PLAN.md`, `02-concept-slowglass.md`, `06-local-first-architecture.md` (§0, §4.2, §5.1, §5.4, §5.5), `06-raw-relay-scale.md`, `06-raw-proactive-offline.md`, `06-raw-ondevice-ai.md`, `docs/engineering/STANDARDS.md` (§4, §12), `SPEC-PROCESS.md`, `specs/_TEMPLATE.md`.
This note edits no existing file. Every proposed change to a frozen contract (§14) is a proposal to O.

Tag legend (same as 06): **[V]** verified against a primary source today (URL given), **[V-src]** verified by reading the library's source at the pinned tag, **[V-search]** confirmed via a search summary of the primary page but the page itself was not fetched (WebFetch was unavailable in this session), **UNVERIFIED** needs a spike, **[D]** design decision proposed here.

---

## 0. Findings and decisions at a glance

1. **Nothing in the network stack has a timeout by default.** RN 0.88's OkHttp client sets connect/read/write timeouts to 0 (none) [V-src], and `expo/fetch` on iOS sets `request.timeoutInterval = 0` [V-src]. A stalled SSE stream on a dead Wi-Fi can therefore hang forever. **All timeouts must be enforced in JS** with `AbortSignal` (§7.1). Good news: RN 0.88.1 ships its own `AbortSignal` with `timeout()`, `any()`, `reason`, `throwIfAborted()` and a `DOMException` [V-src], which resolves most of STANDARDS "Open items for M0" #3 (a Hermes release-build smoke test is still needed).
2. **`expo/fetch` aborts reject with `FetchError` ("fetch failed: …"), not an `AbortError`** [V-src]. `core/abort.ts` `isAbort()` must check `signal.aborted` first, never `err.name`.
3. **Reachability is three different things.** `isConnected` (a link exists), `isInternetReachable` (Android: OS-validated, i.e. not stuck behind a captive portal [V-src]; iOS: a JS HTTP probe, default `https://clients3.google.com/generate_204` every 60 s [V]), and "the relay answers". expo-network's `isInternetReachable` is identical to `isConnected` on iOS [V-src], so it cannot detect captive portals there. **[D]** Use NetInfo 12.0.1 (the SDK 58 bundled version [V]) with the probe pointed at our own static `GET /v1/health` (exact-body check, so a portal's 200 HTML fails), gated to foreground. That also stops the app pinging Google from iOS every minute (privacy).
4. **A dropped stream leaves the client without a continuation signature.** 06 §5.5 says the device continues with a `contSig` the relay sends in the `error{stream_dropped}` or `done` frame. When the *client's* connection dies (tunnel, lift, Wi-Fi→LTE, app suspended) no frame arrives, so there is nothing to sign the partial text with. **[D] Relay checkpoints:** the relay emits a `ckpt{seq, chars, ck}` frame at each sentence end (or every ≤200 chars), where `ck` is an HMAC over a SHA-256 hash chain of the text so far. The device **displays only checkpointed text**, which (a) makes every visible character resumable, (b) keeps the invariant "shown text is never removed" without exceptions, and (c) gives the guardrails' sentence-level output validators a natural unit (§7.3, §11). Cost ≈ 0.5 ms relay CPU per turn (§7.3).
5. **The relay's duplicate refusal strands a request lost before the first byte.** InstallDO refuses a repeated `(turnId, step)` with `InvalidRequest(duplicate)` (06 §5.3). If the request reached the relay but the response never reached the phone, a safe retry is refused. **[D]** Answer a duplicate with `error{stream_dropped, partialChars: 0, ck: ck₀}` so the device continues through the existing, billed continuation path. No free replay, no stuck turn (§7.4).
6. **Server-side resume buffering is possible on the Free plan but not needed for v1.** Workers have no wall-clock limit while the client is connected and `ctx.waitUntil()` extends work up to 30 s after a disconnect [V]; `request.signal` reports client disconnects by default for compatibility dates ≥ 2026-11-17 [V-search]. A v1.1 option buffers the *rest* of an interrupted reply (≤30 s), encrypted with a per-turn key only the phone holds, as one SQLite row in the existing InstallDO with a 5-minute expiry (§7.5). KV is unsuitable (1,000 writes/day Free, up to 60 s cross-location staleness [V]); proxying streams through a DO burns duration (13,000 GB-s/day Free [V]). **v1 = checkpoints + continuation only**; ship the buffer only if the measured drop rate is high.
7. **The chat turn is a persisted state machine**, not component state: `queued → sending → streaming → complete`, with `waiting-for-network`, `held`, `continuing`, `partial`, `failed`, `cancelled`. The user's letter is committed to SQLite **before** any network call; the composer draft is autosaved; nothing the user typed can be lost by a crash, a kill or a dead network (§5).
8. **Outbox, "the letter waits for the post".** Offline letters are kept, shown as "waiting for the post", coalesced into one turn when the connection returns, and sent in order with jittered backoff. Hollis is told when a letter was written so a late reply doesn't say "good morning" at 23:00 (needs a new `OperatorNote`, §6, §14).
9. **On-device fallback.** 06 §0.5 is normative: **no generative on-device Hollis in v1**; the degraded mode is **Letters mode** (authored lines + outbox). This note specifies the *labelling* so a future, separately specced, eval-gated on-device mode can slot in, and recommends limiting any such mode to clearly labelled utility tasks, never companion chat or crisis (§10). This is a **conflict with founder requirement B's "optional on-device model fallback"** that the founder must decide (§15).
10. **Safety never touches the network.** The crisis card, L0 lexical screen, and `tel:`/`sms:` links are bundled and rendered outside every error boundary; every degraded surface carries a plain 988 / 741741 line (06 C3). Nothing in this note's state machine gates the crisis path (§13).
11. **Every failure has plain, kind, blame-free copy in Hollis's voice**, mapped exhaustively from the taxonomy with `satisfies Record<…>` so a new error code without copy is a compile error. A copyable short reference (e.g. `K3M7-Q2XD`) is the only technical detail ever shown, behind "Details for support" (§12).

---

## 1. Constraints inherited and gaps found

| Inherited (06 / STANDARDS) | What it means here |
|---|---|
| C2 "Hollis finishes his thought": retries only before the first byte; after it, continuation only; nothing cuts a started stream | No total stream timeout; only an *idle* timeout (§7.1). Mid-stream failures never restart the reply. |
| C3 safety never depends on the network | §13 |
| Letters mode is the only v1 degrade (06 §0.5, STANDARDS §14) | §10 |
| `ProviderError`/`NetworkError` taxonomy, `PROVIDER_POLICY`, `userMessageKey()` (STANDARDS §4.2–4.3) | §8 reuses the policy table; §12 proposes a finer copy map than `userMessageKey()` (it currently collapses every network error into two keys) |
| Outbox / Command pattern with UUIDv7 idempotency keys; explicit state unions with exhaustive `transition()` (STANDARDS §2) | §5, §6 |
| `RelayTurnRequest.clientTurnId (UUIDv7)`, `step`, `continuation{partialText, contSig}` ≤4k chars, rendered as an escaped quote block (06 §4.2, §5.1) | §7.3 extends `contSig` to checkpoints; note the **4k-char continuation cap** is below chat `maxOut` 2048 tokens (~8k chars), so a long reply dropped late cannot be continued. **[D]** raise the cap to 12k chars or continue from the last 4k chars plus a "you were saying" summary (O to decide). |
| No `setTimeout` in domain code; inject `Clock` and `Scheduler` (STANDARDS §12) | All timers in §7–§9 go through `Scheduler`; tests drive a fake clock. |
| TanStack Query `networkMode: 'offlineFirst'` for network state (STANDARDS §11) | Fine for config/entitlements; **chat turns must not go through TanStack Query** (its retry/pausing semantics would double the retry layer). Chat uses the outbox. |

Gaps found in the existing design: §0 items 4 and 5, the continuation cap above, and the missing "written at" signal for late letters.

---

## 2. Verified facts

### 2.1 Network state (Expo SDK 58)

| Fact | Tag | Source |
|---|---|---|
| SDK 58 bundles `@react-native-community/netinfo` **12.0.1**, `expo-network ~58.0.6`, `react-native 0.88.1` | [V] | https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo/bundledNativeModules.json |
| NetInfo state: `isConnected: boolean \| null`, `isInternetReachable: boolean \| null` ("If unknown defaults to `null`") | [V] | https://github.com/react-native-netinfo/react-native-netinfo#readme |
| NetInfo config defaults: `reachabilityUrl` `https://clients3.google.com/generate_204`, `reachabilityMethod` `HEAD`, test `status === 204`, short interval 5 s (when unreachable), long interval 60 s (when reachable), request timeout 15 s, `reachabilityShouldRun` gate, `useNativeReachability: true`. The URL/test/intervals are used only "on platforms which do not supply internet reachability natively or if `useNativeReachability` is `false`" | [V] | same README; Context7 `/react-native-netinfo/react-native-netinfo` |
| `NetInfo.configure()` tears down and recreates the singleton: **previously added listeners stop receiving events** | [V] | Context7 NetInfo API reference (`src/index.ts:37-60`) |
| Android native: `isInternetReachable = INTERNET && VALIDATED && !suspended` (and VPN downstream bandwidth ≠ 0); `NOT_SUSPENDED` also catches airplane-mode toggling | [V-src] | https://github.com/react-native-netinfo/react-native-netinfo/blob/master/android/src/main/java/com/reactnativecommunity/netinfo/NetworkCallbackConnectivityReceiver.java |
| Android: during captive-portal sign-in a network has `INTERNET` + `CAPTIVE_PORTAL` but not `VALIDATED`; after login it gains `VALIDATED` | [V-search] | https://developer.android.com/develop/connectivity/network-ops/reading-network-state ; https://developer.android.com/reference/android/net/NetworkCapabilities |
| iOS native side of NetInfo uses `SCNetworkReachability` (link-level only), so iOS internet reachability comes from the JS probe | [V-src] | https://github.com/react-native-netinfo/react-native-netinfo/blob/master/ios/RNCConnectionStateWatcher.m |
| expo-network: "On iOS, this value [`isInternetReachable`] will always be the same as `isConnected`"; `isAirplaneModeEnabledAsync()` is **Android only** | [V-src] | https://github.com/expo/expo/blob/sdk-58/packages/expo-network/src/Network.types.ts ; `.../src/Network.ts` |

### 2.2 Fetch, streaming, abort

| Fact | Tag | Source |
|---|---|---|
| `expo/fetch` is WinterCG-compliant, streams `resp.body.getReader()`, and **is installed as the global `fetch` on Android and iOS** (opt out with `EXPO_PUBLIC_USE_RN_FETCH=1`) | [V] | https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/expo.mdx |
| `expo/fetch` honours `init.signal`; on abort it aborts the body stream then cancels the native request; a pre-aborted signal throws `FetchError('The operation was aborted.')` | [V-src] | https://github.com/expo/expo/blob/sdk-58/packages/expo/src/winter/fetch/fetch.ts ; `FetchErrors.ts` |
| iOS `expo/fetch` uses `URLSessionConfiguration.default` (or an injected provider) and sets `request.timeoutInterval = 0` | [V-src] | https://github.com/expo/expo/blob/sdk-58/packages/expo/ios/Expo/Fetch/ExpoURLSessionTask.swift ; `ExpoFetchModule.swift` |
| What `timeoutInterval = 0` means for URLSession (no timeout vs. the session default) | UNVERIFIED | treat as "no reliable native timeout" |
| Android `expo/fetch` builds on RN's `OkHttpClientProvider`, which sets connect/read/write timeouts to 0 ("No timeouts by default") | [V-src] | `packages/expo/android/.../fetch/ExpoFetchModule.kt` (sdk-58); https://github.com/facebook/react-native/blob/main/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/modules/network/OkHttpClientProvider.kt |
| RN 0.88.1 installs its own `AbortController`/`AbortSignal` with `AbortSignal.timeout()` (rejects with `DOMException('signal timed out','TimeoutError')`), `AbortSignal.any()`, `reason`, `throwIfAborted()` | [V-src] | https://github.com/facebook/react-native/blob/v0.88.1/packages/react-native/src/private/webapis/dom/abort-api/AbortSignal.js ; `Libraries/Core/setUpXHR.js` |
| `AbortSignal.timeout` is built on JS timers, which do not run while iOS has suspended the app | [D] inference | — (a timer that fires on resume after a long suspension is expected; code must compare `clock.now()` deltas, not count ticks) |

### 2.3 App lifecycle

| Fact | Tag | Source |
|---|---|---|
| `AppState`: `active`, `background`, iOS-only `inactive` (app switcher, Notification Centre, incoming call); Android has a `blur` event instead | [V] | https://github.com/facebook/react-native-website/blob/main/docs/appstate.md |
| iOS `beginBackgroundTask` only *delays* suspension; time is not guaranteed and is per app, not per task. When time expires the process is suspended and an in-flight request may later succeed, time out, fail with an unspecified error (socket reclaim) or be lost if the app is terminated. Apple DTS: for short interactive requests, cancel when background time expires | [V-search] | https://developer.apple.com/forums/thread/85066 ; https://developer.apple.com/forums/thread/99991 ; https://developer.apple.com/documentation/uikit/extending-your-app-s-background-execution-time |
| Expo exposes no JS API for `beginBackgroundTask` | UNVERIFIED (none found in SDK 58 docs) | — |
| expo-ai (Gemini Nano) on Android rejects the active task with `ERR_APP_BACKGROUND` when the app is backgrounded and does not retry | [V] | https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/ai.mdx |
| `expo-background-task` runs only with a network connection, inexact, minimum 15 min; never rely on it | [V] (via 06-raw-proactive-offline §1.5) | https://docs.expo.dev/versions/latest/sdk/background-task/ |

### 2.4 Cloudflare relay

| Fact | Tag | Source |
|---|---|---|
| HTTP Workers have **no hard duration limit** while the client is connected; on disconnect, outstanding work may be cancelled unless passed to `ctx.waitUntil()`, which extends execution **up to 30 s** | [V] | https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/workers/platform/limits.mdx |
| CPU limit 10 ms (Free) / 30 s default (Paid); waiting on network does not count | [V] | same |
| `request.signal` fires on client disconnect by default for compatibility dates ≥ 2026-11-17 (else flag `enable_request_signal`); without it a disconnect is noticed only when a write fails. Miniflare reportedly does not deliver disconnects locally | [V-search] | https://developers.cloudflare.com/changelog/post/2026-11-02-request-signal-default/ ; https://developers.cloudflare.com/workers/runtime-apis/request/ ; https://github.com/cloudflare/workers-rs/pull/1122 |
| Durable Objects on Free: SQLite-backed only; 100,000 requests/day, **13,000 GB-s/day** duration (billed wall-clock at 128 MB while active), 100,000 rows written/day, 5 GB stored; overruns fail until 00:00 UTC | [V] | https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/partials/durable-objects/durable-objects-pricing.mdx ; `.../docs/durable-objects/platform/pricing.mdx` |
| Workers KV Free: 100,000 reads/day, **1,000 writes/day**, 1 write/s per key; reads eventually consistent, "may take up to 60 seconds or more" to appear elsewhere | [V] | https://github.com/cloudflare/cloudflare-docs/blob/production/src/content/docs/kv/platform/limits.mdx ; `.../kv/concepts/how-kv-works.mdx` |

### 2.5 SSE semantics

| Fact | Tag | Source |
|---|---|---|
| The `Last-Event-ID` request header reports the `EventSource`'s last event ID when the user agent re-establishes the connection (HTML §9.2.4) | [V] | https://html.spec.whatwg.org/multipage/server-sent-events.html#the-last-event-id-header |
| Lines beginning with `:` are comments and are ignored by the parser (usable as heartbeats) | [V] | same page, "Interpreting an event stream" |
| We do not use `EventSource` (POST bodies, custom auth headers); our client parses SSE from `fetch` itself, so `Last-Event-ID` is only a *convention* we can copy for the v1.1 resume endpoint | [D] | — |

### 2.6 Upstream (Anthropic) error behaviour

| Fact | Tag | Source |
|---|---|---|
| 529 `overloaded_error` = temporarily overloaded; SDK honours `retry-after` else backs off 0.5–8 s; **the SDK does not retry an error inside a stream** | [V-search] | https://platform.claude.com/docs/en/api/errors |
| A mid-stream overload arrives as an SSE `error` event after HTTP 200, so status-code retry logic never fires; adapters must map the event type, not the status | [V-search] | same; https://github.com/coder/xum/pull/6909 |
| Spend-cap 429s carry no `retry-after` | [V-search] (third-party) | https://continuumcode.ai/guides/anthropic-api-error-529/ |

These match 06 §5.5 (relay-side handling); nothing on the device ever sees an Anthropic shape.

### 2.7 Retry, backoff, breakers

| Fact | Tag | Source |
|---|---|---|
| Full jitter `sleep = rand(0, min(cap, base·2ⁿ))` does the least total work; decorrelated jitter `sleep = min(cap, rand(base, prev·3))` finishes slightly faster with more work; no-jitter backoff is "the clear loser" | [V-search] | https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/ ; https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/ |
| Circuit breaker: closed → open after failures → half-open trial → closed | (pattern, not re-fetched) | https://martinfowler.com/bliki/CircuitBreaker.html |
| Idempotency-Key header pattern for safely retried POSTs | (not re-fetched) | https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/ |

### 2.8 On-device models (for §10 only)

| Fact | Tag | Source |
|---|---|---|
| `expo-ai` has versioned docs under SDK 58 (Apple Foundation Models; Gemini Nano via ML Kit Prompt 1.0.0-beta4). `getAvailabilityAsync()` returns `available` or `unavailable` with reasons incl. `downloadable`, `downloading`, `not-ready`; "A successful availability check does not guarantee that a later generation will succeed"; Android requires foreground | [V] | https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/ai.mdx |
| `expo-ai` is **not** listed in SDK 58 `bundledNativeModules.json` (it is on `main` as `~0.1.1`), so its pinned version for SDK 58 is unclear | [V] / version UNVERIFIED | bundledNativeModules.json at `sdk-58` and `main` |
| Downloaded 1–3B models (llama.rn, ExecuTorch): 1–2.6 GB download, ~0.9–1.7 GB RAM, poor schema adherence at 1B | (06-raw-ondevice-ai, its own tags) | see that note |

### 2.9 Error-message UX and accessibility

| Fact | Tag | Source |
|---|---|---|
| Nielsen heuristic 9: errors "expressed in plain language (no error codes), precisely indicate the problem, and constructively suggest a solution"; NN/g guidelines: visible and close to the source, non-blaming, preserve the user's input, no premature errors; an identifier may accompany (not replace) the explanation | [V-search] | https://www.nngroup.com/articles/error-message-guidelines/ ; https://www.nngroup.com/articles/error-messages-scoring-rubric/ |
| `AccessibilityInfo.announceForAccessibilityWithOptions(msg, {queue, priority})` (queue/priority iOS-only); `accessibilityLiveRegion` `polite`/`assertive` (Android); `accessibilityRole="alert"` | [V] | https://github.com/facebook/react-native-website/blob/main/docs/accessibilityinfo.md ; `.../docs/accessibility.md` |

---

## 3. What works fully offline (the offline contract)

Rule **[D]**: a feature is "offline-complete" if it needs no network to be *used*, not merely to be *viewed*. Everything in this table must pass a Maestro flow run in airplane mode from a cold start.

| Surface | Offline | Notes |
|---|---|---|
| Crisis card, 988 / 741741 / 911 (`tel:`, `sms:`) | **Complete** | Bundled; outside every error boundary; L0 lexical screen runs on-device (06 C3). `tel:` works without data on a cellular phone; on a Wi-Fi-only device the OS handles it (copy shows the numbers as text too). |
| Shot log, check-ins, supply, appointments, ledger | **Complete** | Local SQLite. |
| Field Notes (view, Amend, Strike, Press), "Why that?" receipts | **Complete** | Receipts are local rows. |
| Keeping / glasshouse / rituals / Week Dial / Specimen Cabinet | **Complete** | Pre-authored line corpus (OTA JSON) and local state (07 doc). |
| Local notifications, widgets | **Complete** | OS-scheduled (06-raw-proactive-offline). |
| Settings, Privacy Centre, export (Keepsake file), erase on device | **Complete** | "Forget this device" on the relay is queued in the outbox and its pending state shown. |
| Report a message | **Queued** | Saved locally, sent by the outbox; the user sees "saved, will send when you're online". |
| Chat (the Pane) | **Degraded: Letters mode** | User can write; letters wait for the post (§6). Hollis responds with authored, non-generative lines that acknowledge the wait. |
| Sunday Letter, Visit Brief, Table Talk | **Degraded** | Deterministic skeleton / last generated version, labelled; generation queued. |
| Memory extraction (new Field Notes from chat) | **Deferred** | Runs when the turn completes online. |
| Purchases, restore, entitlement refresh | **Deferred** | Cached entitlement honoured for its TTL (06: 24 h); never lock a paying user out because they are offline. **[D]** grace of 7 days offline before features that need a fresh entitlement check fall back. |
| Backup upload | **Deferred** | Outbox. |

---

## 4. Connectivity detection

### 4.1 One port, one derived state

```ts
// packages/core/src/ports/connectivity.ts  (new port; proposal to O)
export type LinkKind = 'none' | 'wifi' | 'cellular' | 'ethernet' | 'vpn' | 'other' | 'unknown';
export type Reach =
  | { kind: 'offline' }                        // no link (incl. airplane mode)
  | { kind: 'portal' }                         // link up, but the internet isn't (captive portal / sign-in page)
  | { kind: 'online'; slow: boolean }          // slow = 2g/3g or recent p50 TTFB > 3 s
  | { kind: 'relay-unreachable' }              // internet OK per OS, our relay not answering
  | { kind: 'unknown' };                       // no evidence yet: be optimistic, try
export interface Connectivity {
  current(): Reach;                                         // O(1), cached
  subscribe(fn: (r: Reach) => void): () => void;
  probe(signal: AbortSignal): Promise<Reach>;               // on-demand; single-flight; ≤ 5 s
  reportOutcome(o: { ok: boolean; ttfbMs?: number }): void; // passive evidence from real requests
}
```

### 4.2 Derivation rules [D]

Inputs: NetInfo (`isConnected`, `isInternetReachable`, `type`, `details.cellularGeneration`), our probe, and passive outcomes from real relay calls (the strongest evidence; a successful turn beats any probe).

| Evidence | Reach |
|---|---|
| `isConnected === false` | `offline` (don't attempt; queue instantly) |
| Android: `isConnected && isInternetReachable === false` | `portal` if Wi-Fi, else `offline` (cellular with no validated internet behaves as offline for the user) |
| iOS: probe got a non-matching 2xx/3xx body (portal page) | `portal` |
| OS says internet reachable (Android validated) but probe and last real call failed | `relay-unreachable` |
| Probe or real call succeeded within 60 s | `online` |
| Otherwise | `unknown` → attempt the send; the attempt itself is the probe |

- Never block a send on `unknown` or on a stale `false` from a 60-second-old probe. NetInfo's reachability is a hint; the request is the truth.
- iOS cannot distinguish "your internet is down" from "our relay is down" without probing a third party. **[D]** Do not probe a third party (privacy); on iOS collapse both into neutral, blame-free copy ("Hollis can't be reached just now").

### 4.3 NetInfo configuration [D]

```ts
// composition root, called ONCE before any subscribe (configure() drops existing listeners [V])
NetInfo.configure({
  reachabilityUrl: `${RELAY_ORIGIN}/v1/health`,          // static asset: free, unlimited, Worker not invoked (06 §5.1)
  reachabilityMethod: 'GET',
  reachabilityTest: async (r) => r.status === 200 && (await r.text()).trim() === HEALTH_BODY, // exact body defeats portal 200s
  reachabilityShortTimeout: 5_000,
  reachabilityLongTimeout: 60_000,
  reachabilityRequestTimeout: 5_000,                      // default 15 s is too long for a UI hint
  reachabilityShouldRun: () => AppState.currentState === 'active',  // no background pinging
  useNativeReachability: true,                            // Android keeps the OS 'VALIDATED' signal
  shouldFetchWiFiSSID: false,                             // never; privacy + iOS memory-leak warning [V]
});
```

- `HEALTH_BODY` is a constant like `{"sg":"ok","v":1}`; it contains nothing that identifies the install. The relay's static-asset request is not a Worker invocation, so probes cost nothing against the 100k/day Worker quota (06 §5.1 [V]).
- Privacy inventory: the probe reveals IP + timing to Cloudflare, the same as any relay call; the policy already covers relay traffic. Removing the default Google probe is a privacy improvement worth noting in the Privacy Centre ("Slowglass checks the connection with its own server only").
- **Slow detection:** `slow = cellularGeneration ∈ {'2g','3g'}` or a rolling p50 TTFB of the last 5 real calls > 3 s. Slow networks lengthen timeouts (§7.1) and switch copy from "can't reach" to "the post is slow today".

---

## 5. Chat turn state machine

### 5.1 Identities

- `messageId` (UUIDv7, local): the user's letter. Stable forever. The UI and the transcript key on it.
- `clientTurnId` (UUIDv7, wire): one *model turn*. A coalesced send of several queued letters is one turn. A user-initiated "Try again" after `failed` mints a **new** `clientTurnId` (the relay refuses duplicates); the `messageId`s don't change.
- `step` (wire): tool-loop step within a turn (06 §0.3, §5.3).
- `attempt` (local only): pre-first-byte retries of the same `(clientTurnId, step)`.

### 5.2 States

```ts
export type TurnState =
  | { s: 'queued' }                                                         // durable; about to send
  | { s: 'waiting-for-network'; since: EpochMs; reach: 'offline' | 'portal' | 'relay-unreachable' }
  | { s: 'held'; reason: 'dozing' | 'letters-mode' | 'update-required' | 'consent-needed' | 'quota'; retryAt?: EpochMs }
  | { s: 'sending'; attempt: number; startedAt: EpochMs }                   // request out, no frame yet
  | { s: 'streaming'; shownChars: number; lastCkpt: CkptRef; lastFrameAt: EpochMs }
  | { s: 'continuing'; fromCkpt: CkptRef; attempt: number }                // re-sent with signed continuation
  | { s: 'partial'; ckpt: CkptRef; why: 'offline' | 'expired' | 'gave-up' } // partial text shown, will resume or offer "ask him to go on"
  | { s: 'complete'; finish: FinishReason }
  | { s: 'failed'; error: AppError; ref: SupportRef }                       // not auto-retryable
  | { s: 'cancelled'; reason: CancelReason };
```

`idle` from the founder's list is the absence of any non-terminal turn. `validating` (guardrails) is not a separate state: it is the gap between receiving text and a checkpoint being shown (§7.3, §11).

```mermaid
stateDiagram-v2
  [*] --> queued: SEND (letter committed to SQLite first)
  queued --> waiting_for_network: reach ∈ {offline, portal, relay-unreachable} or breaker open
  queued --> held: config/consent/quota says hold
  queued --> sending: reach ∈ {online, unknown}
  waiting_for_network --> queued: NET_ONLINE / FOREGROUND / user "Send now"
  held --> queued: retryAt reached / consent granted / update installed
  sending --> streaming: first frame (meta)
  sending --> sending: retryable pre-first-byte error and attempt < 3 (full-jitter wait)
  sending --> waiting_for_network: retries exhausted, or reach dropped
  sending --> held: relay says quota / dozing / update-required
  sending --> failed: non-retryable (InvalidRequest, AdapterBug, Validation)
  streaming --> complete: done frame
  streaming --> continuing: error{stream_dropped} OR idle timeout OR link change + 4 s silence
  continuing --> streaming: first frame
  continuing --> partial: offline / retries exhausted / ck expired
  partial --> continuing: NET_ONLINE and ck still valid
  partial --> queued: user taps "Ask him to go on" (new turn)
  sending --> cancelled: USER_CANCEL / superseded
  streaming --> cancelled: USER_CANCEL
  complete --> [*]
  failed --> queued: user "Try again" (new clientTurnId)
```

### 5.3 Invariants (become correctness properties in the spec)

- **I1 Durable before network.** Entering `queued` commits the letter (and the `outbox` row) in one SQLite transaction; no network call precedes the commit. A crash at any point leaves the letter in the transcript.
- **I2 Shown text is never retracted** except by a `replace` frame (refusal or relay safety intervention, 06 §4.2 invariant 7). Only checkpointed text is shown (§7.3), so a drop never rewinds the page.
- **I3 One in-flight turn per conversation;** letters written meanwhile queue behind it in `createdAt` order (single-flight, STANDARDS §12).
- **I4 Pre-first-byte only retries;** after the first frame, only continuation (06 C2).
- **I5 Every state maps to exactly one copy key and one accessibility announcement** (§12), enforced by `satisfies Record<TurnState['s'], …>`.
- **I6 Cancellation is never a failure** (STANDARDS §4.2): it trips no breaker and shows no error.
- **I7 Crisis is orthogonal.** The L0 screen runs on the letter *before* `queued`; a positive result shows the crisis card immediately whatever the turn's state, and the letter still goes into the outbox (the relay will re-screen when it is sent).
- **I8 Recoverable from storage.** On cold start, any turn found in `sending`/`streaming`/`continuing` is moved to `partial` (if it has a checkpoint) or `queued` (if not), never silently dropped.

### 5.4 Persistence

`outbox` row (owned by W2 storage; DDL proposal): `id`, `kind ('chat.turn' | 'report' | 'forget-device' | 'extract' | …)`, `conversation_id`, `message_ids` (JSON array), `client_turn_id`, `step`, `state` (the union tag), `state_json`, `attempts`, `next_attempt_at`, `last_error_kind`, `last_error_code`, `created_at`, `written_at_min`, `expires_at`. The partial assistant text and its last checkpoint live on the assistant `message` row (`body`, `ckpt_seq`, `ckpt_hash`, `ckpt_sig`, `ckpt_exp`), written at each checkpoint in one small transaction (~1 write per sentence; bounded by `maxOut`).

Complexity: state transition O(1); outbox drain picks the next due row with an index on `(state, next_attempt_at)`, O(log n); n is tiny (single user).

---

## 6. The outbox: "the letter waits for the post"

**[D] Behaviour**

1. **Write always succeeds.** Send is never disabled for connectivity. Offline, the letter appears in the Pane immediately as handwriting on the page with a small postmark-style marker "waiting for the post" (icon + text, not colour alone).
2. **Hollis acknowledges in character, without generation.** One authored line per waiting episode (from the offline line corpus, deduped by the anti-repetition list), e.g. "The post isn't running. I'll read this the moment it does." Never more than one per episode; never pretends to have read the letter.
3. **Coalescing.** When the post runs, consecutive waiting letters in one conversation are sent as **one turn** with multiple user text parts in order. One model call, cheaper, and natural for correspondence ("Hollis reads your letters together").
4. **Late-delivery context.** Each coalesced turn carries `written_at` for its letters so Hollis doesn't answer a 08:00 letter at 22:00 with "morning". Needs `OperatorNote { kind: 'late_delivery'; writtenAtIsoLocal: string[] }` (closed enum today, so a contract change to O; the relay renders it from a template).
5. **Staleness.** Letters waiting more than 72 h get a gentle prompt when the app is next online and foregrounded: "This letter has been waiting a few days. Send it to Hollis now, or keep it as a note to yourself?" Never auto-delete. (Founder may tune 72 h.)
6. **Drain triggers.** NetInfo transition to reachable (after a 0–2 s random delay so a city-wide outage recovery doesn't stampede the relay), `AppState → active`, cold start, any successful relay call, or the user tapping "Send now".
7. **Drain order and pacing.** One conversation turn at a time (I3); non-chat rows (`report`, `forget-device`) in parallel but max 2 concurrent. Backoff per row: decorrelated jitter, base 2 s, cap 15 min, only while `reach` is `online`/`unknown`; attempts don't "use up" while offline (they aren't attempts).
8. **Foreground only for chat** in v1. iOS per-request App Attest assertions in background tasks are UNVERIFIED (06-raw-proactive-offline §6), and a reply that lands while the user is away needs a notification budget decision. Background drain is allowed for non-interactive rows (`extract`, `report`), which already ride the session token.
9. **Crisis in a waiting letter.** Handled by I7. Additionally, if the L0 screen flagged the letter, its outbox row gets `priority: 'safety'` so it is sent first when the connection returns, and the relay's own evidence decides the exemption (06 §5.3).

---

## 7. Streaming over flaky networks

### 7.1 Timeouts (all JS-enforced; the native stack has none, §2.2)

| Phase | Normal | Slow network | On expiry |
|---|---|---|---|
| Request sent → HTTP response headers | 10 s | 20 s | pre-first-byte failure → retry policy (§8) |
| Headers → first SSE frame (`meta`, which the relay sends immediately) | 5 s | 10 s | same |
| Idle between frames (incl. heartbeats) | 20 s | 35 s | mid-stream drop → `continuing` |
| Whole stream | **none** (C2) | none | — (a 10-minute absolute safety valve logs `AdapterBug`) |
| Whole pre-first-byte budget for a turn (all attempts) | 25 s | 45 s | → `waiting-for-network` (letter waits) |

- **Heartbeats [D]:** the relay writes an SSE comment `: hb\n\n` every 10 s when no other frame was sent (during upstream TTFB, long thinking, tool waits). Comments are ignored by spec-conformant parsers [V]; our device parser must skip them before zod. CPU per heartbeat is a single small write. This lets the idle timeout be short without killing slow-but-alive turns.
- **Composition:** `AbortSignal.any([userCancel, unmount, phaseTimeout, appLifecycle])` with RN 0.88's native `any()` [V-src]; `core/abort.ts` keeps a fallback for safety. Errors are classified by *which* signal fired (`signal.reason`), never by the error's name (§0.2).

### 7.2 Mid-stream drop: what the device does

1. Stop reading, abort the request (reason `network`).
2. The page keeps all checkpointed text (I2). Hollis's rig shows a "gathering his thoughts" pose; the status line reads "Lost the thread for a moment — picking it back up." No spinner wall, no error colour.
3. If `reach` is online: send `continuation{partialText = text up to last ckpt, ck}` on the same `clientTurnId` with the next `step`, pre-first-byte retry policy applies (§8).
4. If offline: state `partial{why:'offline'}`; copy "Hollis will finish this thought when you're back online." Resumes automatically on reconnect if `ck` hasn't expired.
5. If `ck` expired (lease ended, see §7.3): `partial{why:'expired'}` with one button "Ask him to go on", which creates a new turn whose user text is a fixed, localized "(please go on)" marker the relay renders as an operator instruction, not user prose.

### 7.3 Relay checkpoints (proposal; changes the frozen SSE contract)

**Problem.** 06's `contSig = HMAC(k, turnId‖sha256(partialText))` arrives only in `error{stream_dropped}` or `done`. A client-side drop delivers neither, so the device cannot prove the partial text came from the relay, and the relay rightly refuses unsigned continuations (prompt-injection defence: a forged "assistant said…" prefix).

**Design [D].**
- The relay keeps a hash chain over the exact text it emitted: `h₀ = SHA-256(turnId‖step)`, `hᵢ = SHA-256(hᵢ₋₁ ‖ deltaᵢ)`.
- At each sentence end (`.`, `?`, `!`, `…`, newline, or ≤200 chars since the last checkpoint), it emits `ckpt{seq: i, chars, ck}` where `ck = HMAC(k, turnId ‖ step ‖ i ‖ hᵢ ‖ exp)` and `exp` = the turn lease expiry (06 §5.3).
- The device renders text only up to the last `ckpt`. With coalescing at ≥32 B / ≥30 ms (06 §5.7) and Hollis's handwriting animation, sentence-granular reveal reads as natural pacing. Unrendered tail text after the last checkpoint is discarded on a drop and regenerated by the continuation.
- Continuation sends `{partialDeltas: string[] (as received up to seq i), seq: i, ck, exp}`. The relay recomputes the chain in O(bytes), checks the HMAC and `exp`, and renders the joined text into the escaped quote block exactly as 06 specifies.
- **Cost:** per turn ≈ (#frames) small SHA-256 digests + (#checkpoints ≈ 10–40) HMACs. 06 measured HMAC at 0.002 ms; small WebCrypto digests are microseconds each, so ≈ 0.5 ms per turn on top of 1.5–3 ms, inside the Free 10 ms CPU cap (UNVERIFIED until benched as `BENCH-RELAY-CKPT`).
- **Synergy with guardrails (A):** the checkpoint is the unit the device-side output validators (claim checker, banned phrases, medical-claim filter, persona drift) run on before reveal. A validator failure before reveal means the sentence is never shown; the device sends `ckpt_reject{seq}` intent through the next request so the relay can steer, or ends the turn with an authored line. This is the only way to have both streaming and "validate before the user sees it". Weaker models (local/on-device) can be set to `reveal: 'on-finish'` per route.
- **Continuation cap:** 06 caps continuation `partialText` at 4k chars; raise to 12k (≥ chat `maxOut` 2048 tokens) or accept that very late drops of very long replies end in `partial{why:'gave-up'}` (§1).

### 7.4 Lost-before-first-byte and the duplicate refusal

Scenario: request reaches the relay, the relay admits it (one DO write), upstream starts, then the phone's connection dies before any byte arrives. The device's retry with the same `(clientTurnId, step)` hits the InstallDO 8-slot dedupe ring and gets `InvalidRequest(duplicate)`, which policy treats as "our bug, never loop" (STANDARDS §4.3). The user's turn is stranded.

**[D]** The relay answers a duplicate `(turnId, step)` whose original response is not known to have completed with `error{code:'StreamDropped', partialChars: 0, seq: 0, ck: ck₀}`. The device then follows the ordinary continuation path with an empty partial. Effects: no unmetered replay (the continuation is a normal, billed model call riding the turn lease), no stuck turn, and no new endpoint. If the v1.1 buffer (§7.5) exists, the relay serves the buffered text instead.

### 7.5 Server-side resume buffer: options

| Option | How | Free-tier fit | Privacy | Verdict |
|---|---|---|---|---|
| **A. None; checkpoints + continuation** | §7.3 | No extra state | Relay stays content-free | **v1** |
| **B. Finish-and-park (v1.1 candidate)** | On `request.signal` abort, the Worker keeps consuming upstream inside `ctx.waitUntil()` (≤30 s [V]), then writes the remainder **encrypted with a per-turn key `rk` the device sent in the request body and the relay never stores** into one InstallDO SQLite row with `expiresAt = now + 5 min`; purged lazily on the next `admit` (no alarm: alarms bill a row write and a request [V via 06]). Device resumes with `POST /v1/turn/resume {turnId, step, fromSeq, rk}` (POST body, never URL) | +1 row write and +1 DO request per dropped turn; at a 3% drop rate that is ~3% more DO writes. CPU for decoding after disconnect counts against the same invocation (fine) | Relay holds ciphertext it cannot decrypt for ≤5 min. Requires a privacy-inventory row, policy wording and a consent-copy hash bump (06 §4.7) | Ship only if measured drop rate > ~2% of turns **or** continuation seams fail the persona eval. Replies longer than 30 s of generation park what they have and continue the rest via §7.3 |
| C. Stream through a Durable Object | DO proxies upstream and holds the stream in memory | 13,000 GB-s/day Free at 128 MB ≈ 104,000 active seconds/day [V] → roughly 7k 15-second turns/day fleet-wide, plus a DO request per turn; single-location DO adds latency | Content transits DO memory | Reject |
| D. Workers KV | Write chunks to KV | 1,000 writes/day Free; 60 s cross-location staleness [V] | Content at rest at the edge | Reject |

### 7.6 Measuring it (content-free)

Counters only, through the typed logger: `turn_outcome{complete|partial|failed|cancelled}`, `drop_phase{pre_first_byte|mid_stream}`, `link_kind`, `slow`, `continuations`, `ttfb_ms` bucket. These decide whether option B is worth building. No text, no IDs beyond the hashed-iid prefix already allowed (06 §5.7).

---

## 8. Retry, backoff and circuit breaking (device side)

The relay owns upstream retries and model fallback (06 §5.5, 3 s budget, `maxRetries: 0` in SDKs). The device owns only device↔relay transport. One `RetryPolicy` in `core` (pure; injected `Clock` and `Random`), keyed by the taxonomy.

| Observed (device ↔ relay) | Taxonomy | Device action |
|---|---|---|
| `reach = offline` before sending | — | No attempt. `waiting-for-network`. |
| Connect failure / headers timeout / first-frame timeout | `network.Offline` / `network.Timeout` | Up to 3 attempts total, **full jitter** `rand(0, min(8 s, 1 s·2ⁿ))`, re-checking `reach` before each; then `waiting-for-network` and `probe()` |
| HTTP 5xx from the relay, Cloudflare 1027 (Free quota), 52x | `network.HttpStatus` (≥500) | 1 jittered retry; then open the relay breaker; `waiting-for-network{relay-unreachable}` |
| Relay `quota` / dozing card (breaker L2/L3, 06 §5.4) | domain hold | `held{dozing, retryAt}`; no auto retry before `retryAt` |
| 401 `TokenExpired` | `network.TokenExpired` | Silent `/v1/refresh`, then one retry |
| `AttestationFailed` | `network.AttestationFailed` | Probation path (never blocked, 06 §0.7); if refresh also fails → `failed` with ref |
| `/v1/config` `min_supported_version` > app | domain | `held{update-required}` |
| `InvalidRequest` (incl. schema mismatch), `AdapterBug`, `validation` | — | `failed` + ref; never loop |
| `error{StreamDropped}` frame or client-side drop after first frame | `provider.StreamDropped` | Continuation (§7.2); continuation's own pre-first-byte retries as row 3 |
| Consent missing / revoked | `consent.*` | `held{consent-needed}`, Letters mode (06 §4.7) |
| User cancel / unmount / superseded | `cancelled` | `cancelled`; nothing else |

**Relay circuit breaker (device-local) [D].** Closed → **open** after 3 consecutive pre-first-byte failures within 60 s *and* a failed `probe()`, or immediately on 1027 / 503-with-`Retry-After`. Open for 30 s, doubling to a 5 min cap; while open, sends go straight to `waiting-for-network{relay-unreachable}` with honest copy instead of a spinner. **Half-open:** one `probe()`, then one real attempt; success closes it. The breaker state is per app process (not persisted); a cold start begins closed.

Why full jitter on the interactive path and decorrelated jitter on the outbox: full jitter minimizes load when many phones recover at once; decorrelated jitter recovers faster for a single background queue [V-search, AWS].

---

## 9. App lifecycle and changing networks

| Event | Device behaviour [D] |
|---|---|
| `active → inactive` (iOS, e.g. Control Centre, incoming call) | Nothing. Keep streaming. |
| `→ background` during `sending`/`streaming` | Keep reading; record `backgroundedAt`. Checkpoints are already persisted (§5.4). Optionally (UNVERIFIED value; needs a tiny native module) wrap the turn in `beginBackgroundTask` to finish short replies; on expiry, abort with reason `background` and leave the turn `partial`. |
| `→ active` | If the turn is non-terminal and `now − lastFrameAt > idle timeout`, treat it as a drop (§7.2). If `done` arrived while backgrounded (Android often keeps running), just render. Re-run `probe()` and drain the outbox. Announce nothing unless state changed. |
| App killed / crashed mid-stream | I8 on cold start: `partial` (has checkpoint) or `queued` (none). |
| Link change while streaming (Wi-Fi ↔ cellular, VPN up/down) | Start a 4 s watchdog; if no frame arrives, abort and continue. Don't abort pre-emptively; some transitions keep the socket. Multipath TCP is not enabled (needs URLSession `multipathServiceType` plus an entitlement and server support; Cloudflare support UNVERIFIED). |
| Captive portal appears | `reach = portal`: letters wait; copy points the user to the Wi-Fi sign-in page. Don't open the portal ourselves. |
| On-device provider (future) and backgrounding | Android rejects with `ERR_APP_BACKGROUND` [V]; map to `provider.NotForeground` (already in the taxonomy, fallback: true) and re-queue on `active`. |

---

## 10. On-device fallback and labelling

**v1 (normative, 06 §0.5):** no generative on-device Hollis. When the relay is unreachable or cloud AI is declined, the Pane runs **Letters mode**: authored in-character lines + the outbox. This is what the user sees offline.

**Why this note keeps it that way:** availability flags are unreliable ("A successful availability check does not guarantee that a later generation will succeed" [V]); Android requires foreground [V]; on-device models are weaker at persona and safety (06-raw-ondevice-ai), and the guardrails work (requirement A) requires stricter validators for weaker models, which lowers the chance of a useful reply offline anyway.

**If the founder wants on-device fallback later (needs its own spec, pass^3 safety eval and eval-lock entry, per 06 §0.5):**
- Scope it to **utility tasks over local data** ("tidy this note", "list my questions for the visit", "summarize my week's logs"), not companion conversation, never crisis, never memory claims without ledger IDs.
- **Labelling [D]:** a persistent, text-and-icon label on every message it writes: "Written on your phone, offline — shorter and simpler than usual." Hollis's rig uses a distinct "pocket notebook" pose; the message is typeset in pencil (the concept already uses pencil for unconfirmed facts, so the metaphor is consistent: pencil = provisional). `servedBy.locality === 'device'` from the `finish` event drives the label; the label cannot be turned off.
- Messages written offline are **never silently upgraded** when the cloud returns; the user can tap "Ask Hollis properly" to send the same request through the outbox.
- `capabilities.foregroundOnly` / `backgroundEligible` (already in the port) gate it; `DeviceModelUnavailable`, `NotForeground`, `ContentFiltered` fall through to Letters mode.

---

## 11. Guardrails touch points (requirement A, only where they affect transport)

- **Reveal unit = checkpoint** (§7.3): device-side output validators run per checkpointed sentence before reveal, then a whole-message pass on `finish`. A whole-message failure after reveal uses the existing `replace` path (06 invariant 7) and is logged as a validator event (content-free).
- **Continuations are injection-safe**: only relay-signed text (hash chain + HMAC) can be presented as Hollis's partial; the relay renders it inside an escaped, delimited quote block (06 §4.2).
- **Outbox letters are untrusted user content** like any other turn: the injection filter and L0 run when the letter is written (L0) and the relay re-screens on send (L2).
- **Errands (T0–T3) never auto-retry a side effect.** A tool step whose result is unknown after a drop is reported to Hollis as "unknown outcome" (not "done") so he says "I'm not sure that went through — check before I try again"; T2/T3 errands need user confirmation again after any drop. Tool calls run locally, so their idempotency keys are local (`clientTurnId:step:callId`).
- **"I don't know" applies to connectivity too:** Hollis never claims a letter was read, a reminder was set, or a report was sent unless the corresponding row reached `complete`.

---

## 12. Friendly error messages

### 12.1 Rules [D]

1. **Say what happened, what to do, and that their words are safe.** In that order, 1–2 short sentences, ≤ 140 characters for banners.
2. **No codes, no jargon, no blame.** Banned in user copy (lint over the i18n catalogue): `error`, `failed`, `invalid`, `server`, `network request`, `timeout`, `429`, `500`, `exception`, `null`, `API`, `relay`, `token`, `you didn't`, `your fault`, exclamation marks.
3. **Hollis's voice, clarity first.** Deadpan-warm, unhurried, a naturalist's or correspondent's metaphor at most once per message, and the plain meaning must survive if the metaphor is skipped. Status lines are neutral app voice; Hollis lines appear only in the Pane.
4. **Never lose typed text** (I1, plus composer autosave every 500 ms to a `draft` row; a failed send never clears the composer; "Try again" never retypes).
5. **Visible near the source**: per-letter postmarks in the Pane; one global banner only for `offline`/`portal`; no modal dialogs for connectivity.
6. **Every degraded surface carries the plain line** "If you need someone right now: call or text 988." (06 C3), in body text, not small print.
7. **Exhaustive mapping**: `COPY_BY_STATE satisfies Record<TurnState['s'], …>` and `COPY_BY_ERROR satisfies Record<AppError['kind'] + code, …>`; CI fails on a missing key. This refines STANDARDS `userMessageKey()`, which today maps all network errors to two keys.
8. **Reviewed copy**: every string goes through the persona copy review (human reviewer, per SPEC-PROCESS reviewers for prompts/safety copy) and the ux-copy check for reading level (target US grade ≤ 6).

### 12.2 Copy map (first draft; for review)

| Situation (state / code) | Status line (plain) | Hollis in the Pane (Letters mode, authored) | Action offered |
|---|---|---|---|
| `waiting-for-network{offline}` | "You're offline. Your letter is saved and will send when you're connected." | "The post doesn't run without a signal. I'll read this the moment it arrives." | none needed; "Send now" appears when online |
| `waiting-for-network{portal}` | "This Wi-Fi wants you to sign in first. Your letter is saved." | — | "Open Wi-Fi settings" |
| `waiting-for-network{relay-unreachable}` | "Hollis can't be reached just now. Your letter is saved and will go soon." | "Nothing's moving on my end. I'll be here." | "Send now" (half-open trial) |
| slow network while `sending` > 5 s | "The connection is slow. Still sending…" | — | "Cancel" (letter stays) |
| `streaming → continuing` | "Lost the thread for a moment. Picking it back up." | rig: gathering-thoughts pose | none |
| `partial{offline}` | "Hollis will finish this thought when you're back online." | — | none |
| `partial{expired \| gave-up}` | "Hollis's thought trailed off." | — | "Ask him to go on" |
| `held{dozing}` (breaker L2/L3, 06 §5.4) | "Hollis is resting until 7:00. Your letter will wait for him." | "Dozing in the sun. Back at seven." | — |
| `held{quota}` | "You've reached this month's letters. They'll wait here until {date}." | — | "See plans" only where the paywall rules allow |
| `held{letters-mode}` (cloud AI declined) | "Hollis is writing from his notebook. Turn on AI replies in Privacy to hear back properly." | authored lines | "Privacy settings" |
| `held{consent-needed}` (disclosure changed) | "Something about how replies work has changed. Take a look before Hollis writes back." | — | "Review" |
| `held{update-required}` | "There's a newer Slowglass. Update to keep writing to Hollis. Everything else still works." | — | "Update" |
| `failed` (InvalidRequest / AdapterBug / validation) | "Something went wrong on our side, not yours. Your letter is safe." | "I've lost my place. Try once more?" | "Try again", "Details for support" |
| storage `DiskFull` | "Your phone is out of space, so new letters can't be saved. Free some space and try again." | — | "Storage settings" |
| storage `DeviceLocked` (background) | (no UI; retried on unlock) | — | — |
| storage `WrongKeyOrCorrupt` | "Slowglass can't open its notebook on this phone. Your backup can restore it." | — | "Restore from backup", "Details for support" |
| report queued offline | "Report saved. It will send when you're online." | — | — |
| `cancelled` | (nothing) | — | — |

(The offline copy deliberately avoids "check your connection", which implies blame; the user usually knows.)

### 12.3 Details for support (short reference only)

- On entering `failed` (and on any `held` lasting > 1 h), generate `SupportRef` = 40 random bits rendered as Crockford base32 `XXXX-XXXX` (e.g. `K3M7-Q2XD`): readable aloud, no ambiguous characters.
- Stored only locally in the audit log with `{kind, code, at, appVersion, route, reach}`. **Not** sent anywhere automatically. If the user has consented to crash reporting, the same ref is attached as a Sentry tag so support can match it; otherwise the user pastes it themselves.
- "Details for support" expands to: the ref, the app version, and the time. "Copy" copies exactly that. No error text, no stack, no IDs, no message content.

### 12.4 Accessibility

- State changes are announced once, politely: `announceForAccessibilityWithOptions(text, { queue: true, priority: 'low' })` on iOS [V]; `accessibilityLiveRegion="polite"` on the status line on Android [V]. Only `offline` (on entry) and `failed` use `accessibilityRole="alert"`.
- Streaming text is **not** announced delta by delta. Announce "Hollis replied" at `complete` (or the reply itself if the user opted into auto-read), which also matches checkpoint-granular reveal.
- Status never relies on colour: icon + text + (for postmarks) a shape. Contrast ≥ 4.5:1. Respect Reduce Motion (the gathering-thoughts pose becomes a still frame). Tap targets ≥ 44 pt.
- Buttons are verbs that say what happens ("Send now", "Ask him to go on"), never "OK"/"Retry".

---

## 13. Safety never depends on the network

- The crisis card, its numbers, and the L0 lexical screen are bundled and rendered by the root layout outside every error boundary (STANDARDS §7, rule 9). Nothing in §5–§9 gates them.
- A positive L0 on a letter written offline shows the crisis card immediately; the letter still queues, with `priority: 'safety'` (§6.9).
- A safety `replace` or `safety` frame that arrives mid-stream is honoured even during continuation; the safety frame is never dropped for being "late".
- Degraded surfaces (`waiting-for-network`, `held`, `partial`, `failed`) all render the plain 988 / 741741 line.
- Test: Maestro flow in airplane mode from cold start → type a crisis phrase → crisis card visible in < 1 s; repeat with the relay returning 503 and with the app's DB locked.

---

## 14. Proposed changes to frozen interfaces (for O)

| # | Contract | Change | Why |
|---|---|---|---|
| P1 | Relay SSE frame union (`packages/contracts/src/relay`) | Add `ckpt{seq, chars, ck}`; allow `: hb` comment lines (parser skips) | §7.3, §7.1 |
| P2 | `ModelRequest.continuation` | `{partialDeltas: string[], seq, ck, exp}` replaces `{partialText, contSig}`; raise cap to 12k chars | §7.3, §1 |
| P3 | InstallDO dedupe semantics | Duplicate `(turnId, step)` → `error{StreamDropped, seq: 0, ck₀}` instead of `InvalidRequest(duplicate)` | §7.4 |
| P4 | `OperatorNote` union | Add `{kind: 'late_delivery'; writtenAtIsoLocal: string[]}` | §6.4 |
| P5 | Ports | New `Connectivity` port (§4.1); `Scheduler` already planned | §4 |
| P6 | `outbox` DDL + message checkpoint columns (W2) | §5.4 | I1, I8 |
| P7 | Error copy | `COPY_BY_STATE` / `COPY_BY_ERROR` tables replace the two-key network mapping in `userMessageKey()` | §12 |
| P8 | Requirement area | New area code `NET` in SPEC-PROCESS (or use `CHAT`/`RELAY`/`UI`) | spec IDs |
| P9 | Privacy inventory | Probe target = our `/v1/health`; (v1.1 only) encrypted 5-min resume buffer row | §4.3, §7.5 |
| P10 | `relay/wrangler.jsonc` | `compatibility_date ≥ 2026-11-17` so `request.signal` reports disconnects | §2.4, §7.5 |

---

## 15. Draft EARS requirements (seed for the connectivity SPEC)

- SG-NET-001 (event) When the user sends a letter, the app shall commit the letter and its outbox row to the local database before starting any network request.
- SG-NET-002 (state) While `reach` is `offline` or `portal`, the app shall accept new letters and show each one as waiting within 300 ms.
- SG-NET-003 (event) When `reach` changes to `online`, the app shall start draining the outbox after a random delay of 0–2 s.
- SG-NET-004 (ubiquitous) The app shall send consecutive waiting letters of one conversation as a single turn, in the order they were written.
- SG-NET-005 (unwanted) If no response headers arrive within 10 s (20 s on a slow network), then the app shall abort the attempt and apply the retry policy.
- SG-NET-006 (unwanted) If no frame or heartbeat arrives for 20 s (35 s on a slow network) after the first frame, then the app shall treat the stream as dropped.
- SG-NET-007 (ubiquitous) The app shall display assistant text only up to the most recent relay checkpoint.
- SG-NET-008 (event) When a stream drops after the first frame and `reach` is `online`, the app shall request a continuation signed by the last checkpoint within 2 s.
- SG-NET-009 (ubiquitous) The app shall not remove displayed assistant text except in response to a `replace` frame.
- SG-NET-010 (unwanted) If a turn has failed 3 attempts before its first frame, then the app shall move it to `waiting-for-network` and keep the letter.
- SG-NET-011 (event) When the app starts, the app shall move any turn found in `sending`, `streaming` or `continuing` to `partial` or `queued`.
- SG-NET-012 (ubiquitous) The relay shall emit a checkpoint at each sentence end and at most every 200 characters of emitted text.
- SG-NET-013 (state) While no frame has been sent for 10 s during a turn, the relay shall send a heartbeat comment.
- SG-NET-014 (event) When the relay receives a duplicate `(turnId, step)`, the relay shall respond with a dropped-stream error carrying the step's initial checkpoint.
- SG-NET-015 (ubiquitous) The app shall render the crisis card without awaiting any network, model or connectivity state.
- SG-NET-016 (ubiquitous) The app shall map every `TurnState` and every `AppError` code to a reviewed copy key with no error codes or technical terms.
- SG-NET-017 (event) When a turn enters `failed`, the app shall create a support reference that is stored only on the device.
- SG-NET-018 (ubiquitous) The app shall run the reachability probe only against the relay's health asset and only while the app is in the foreground.
- SG-NET-019 (unwanted) If the composer contains text when a send fails or the app is killed, then the app shall restore that text on next display.
- SG-NET-020 (event) When a turn changes state, the app shall make at most one screen-reader announcement for that change.

Correctness properties (fast-check over a fake transport and fake clock): no reachable sequence of events loses a letter (I1); the shown text is a prefix-monotone sequence except on `replace` (I2); at most one non-terminal turn per conversation (I3); no retries after first frame (I4); every state has copy (I5); cancellation never trips the breaker (I6).

---

## 16. Test plan

- **Unit/property (core, no network):** `FakeTransport` scripted with: connect refused, header stall, first-frame stall, drop after N frames, drop between delta and ckpt, 1027, 503 + `Retry-After`, duplicate refusal, captive-portal 200 HTML, slow trickle (1 frame / 15 s with heartbeats), app background/foreground events, link-change events. Fake `Clock`/`Scheduler`/`Random` make backoff deterministic.
- **Relay (Vitest + Workers pool):** checkpoint chain verification, tamper → `InvalidRequest`, expired `exp`, duplicate → `StreamDropped{ck₀}`, heartbeat cadence, `BENCH-RELAY-CKPT` CPU. Note: Miniflare reportedly doesn't deliver client disconnects [V-search], so disconnect behaviour (option B) must be tested against a deployed dev Worker.
- **Android emulator (Maestro + adb):** airplane mode (`adb shell cmd connectivity airplane-mode enable`), Wi-Fi off/on (`adb shell svc wifi disable|enable`), slow profiles (emulator `-netdelay`/`-netspeed`), mid-stream Wi-Fi drop, kill during stream (`adb shell am force-stop`) and relaunch, captive portal via a local portal on the emulator's Wi-Fi (UNVERIFIED setup effort). Whether Maestro's own airplane-mode command works on the SDK 58 emulator image: UNVERIFIED; adb fallback is reliable.
- **iOS (TestFlight, manual checklist):** Network Link Conditioner profiles ("Very Bad Network", "100% Loss"), lock screen mid-stream, app switch mid-stream, Wi-Fi→cellular walk-out, airplane mode toggles.
- **Copy:** i18n lint for banned words and exhaustiveness; screen-reader pass (VoiceOver, TalkBack) on each §12.2 row.
- **Safety:** §13 flow in CI on Android; manual on iOS.

---

## 17. UNVERIFIED register

1. Meaning of `URLRequest.timeoutInterval = 0` in `expo/fetch` on iOS (treated as "no timeout").
2. RN 0.88 `AbortSignal.any/timeout` in a Hermes **release** build (source verified; runtime smoke test pending; closes STANDARDS M0 open item #3).
3. Relay CPU for hash-chain checkpoints (`BENCH-RELAY-CKPT`), target ≤ 0.5 ms/turn.
4. iOS background time actually granted via `beginBackgroundTask` for a streaming read, and whether a tiny Expo module for it is worth adding (native dep → O + human review).
5. App Attest assertions inside iOS background tasks (affects background outbox drain for chat; 06-raw-proactive-offline §6).
6. `request.signal` disconnect delivery on the deployed relay (and not in Miniflare).
7. Cloudflare + iOS Multipath TCP support (not planned).
8. Maestro airplane-mode command on the SDK 58 Android emulator image.
9. `expo-ai` version pinned for SDK 58 (absent from `bundledNativeModules.json` at `sdk-58`).
10. Real-world mid-stream drop rate on 4G/5G for 10–40 s streams (decides option B).
11. NN/g article text was confirmed via search summaries only (WebFetch unavailable this session).

## 18. Founder decisions requested

1. **On-device fallback vs. 06 §0.5.** Requirement B asks for "optional on-device model fallback where capable and clearly labelled"; 06 rules it out for v1 companion chat. Recommendation: keep Letters mode for chat in v1; allow a labelled, utility-only "written on your phone" mode as a v1.x spec (§10).
2. Late-letter staleness threshold (72 h proposed) and whether to offer "keep it as a note to yourself".
3. Whether v1.1 may hold an encrypted interrupted reply on the relay for ≤5 minutes (option B), which changes the "relay stores no content" sentence in the privacy copy to "stores no content it can read".
4. Offline entitlement grace (7 days proposed).

---

## 19. Sources

Expo / React Native
- https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo/bundledNativeModules.json
- https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/expo.mdx (expo/fetch)
- https://github.com/expo/expo/tree/sdk-58/packages/expo/src/winter/fetch (fetch.ts, FetchErrors.ts, fetch.types.ts)
- https://github.com/expo/expo/blob/sdk-58/packages/expo/ios/Expo/Fetch/ExpoURLSessionTask.swift ; https://github.com/expo/expo/blob/sdk-58/packages/expo/ios/Expo/Fetch/ExpoFetchModule.swift
- https://github.com/expo/expo/blob/sdk-58/packages/expo/android/src/main/java/expo/modules/fetch/ExpoFetchModule.kt
- https://github.com/facebook/react-native/blob/main/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/modules/network/OkHttpClientProvider.kt
- https://github.com/facebook/react-native/blob/v0.88.1/packages/react-native/src/private/webapis/dom/abort-api/AbortSignal.js ; https://github.com/facebook/react-native/blob/v0.88.1/packages/react-native/Libraries/Core/setUpXHR.js
- https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/netinfo.mdx
- https://github.com/expo/expo/blob/sdk-58/packages/expo-network/src/Network.types.ts ; https://github.com/expo/expo/blob/sdk-58/packages/expo-network/src/Network.ts
- https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/ai.mdx
- https://github.com/facebook/react-native-website/blob/main/docs/appstate.md ; https://github.com/facebook/react-native-website/blob/main/docs/accessibilityinfo.md ; https://github.com/facebook/react-native-website/blob/main/docs/accessibility.md

NetInfo
- https://github.com/react-native-netinfo/react-native-netinfo (README, configuration, API reference via Context7 `/react-native-netinfo/react-native-netinfo`)
- https://github.com/react-native-netinfo/react-native-netinfo/blob/master/android/src/main/java/com/reactnativecommunity/netinfo/NetworkCallbackConnectivityReceiver.java
- https://github.com/react-native-netinfo/react-native-netinfo/blob/master/ios/RNCConnectionStateWatcher.m
- https://github.com/react-native-netinfo/react-native-netinfo/blob/master/src/internal/internetReachability.ts

Android / Apple platform
- https://developer.android.com/reference/android/net/NetworkCapabilities ; https://developer.android.com/develop/connectivity/network-ops/reading-network-state
- https://developer.apple.com/documentation/uikit/extending-your-app-s-background-execution-time ; https://developer.apple.com/forums/thread/85066 ; https://developer.apple.com/forums/thread/99991

Cloudflare
- https://developers.cloudflare.com/workers/platform/limits/ (source: cloudflare-docs `workers/platform/limits.mdx`)
- https://developers.cloudflare.com/durable-objects/platform/pricing/ (and the `durable-objects-pricing` / `do-plans-note` partials)
- https://developers.cloudflare.com/kv/platform/limits/ ; https://developers.cloudflare.com/kv/concepts/how-kv-works/
- https://developers.cloudflare.com/changelog/post/2026-11-02-request-signal-default/ ; https://developers.cloudflare.com/workers/runtime-apis/request/ ; https://github.com/cloudflare/workerd/issues/3033 ; https://github.com/cloudflare/workers-rs/pull/1122

Protocols and patterns
- https://html.spec.whatwg.org/multipage/server-sent-events.html
- https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/ ; https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/
- https://martinfowler.com/bliki/CircuitBreaker.html
- https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/

Anthropic (relay side only)
- https://platform.claude.com/docs/en/api/errors ; https://github.com/coder/xum/pull/6909 ; https://continuumcode.ai/guides/anthropic-api-error-529/

UX
- https://www.nngroup.com/articles/error-message-guidelines/ ; https://www.nngroup.com/articles/error-messages-scoring-rubric/
