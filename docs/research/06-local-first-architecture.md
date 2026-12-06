# 06 — Slowglass revised architecture: local-first, free-first, model-agnostic

Status: **proposed** (design doc of record for the 2026-12-06 founder requirements; supersedes the Architecture, Harness-CI and Execution sections of `docs/PLAN.md` where they conflict). Date: 2026-12-06.
Inputs: `docs/PLAN.md`, `03-plan-review-and-workstreams.md`, `04-*`, `05-asset-pipeline.md`, and the nine raw research notes `06-raw-*.md` (each carries its own source list and [V]/UNVERIFIED tags; this doc inherits them). The gamification spec (`07-gamification-keeping.md`) is out of scope here: this doc only reserves extension points for it (§6.6).

Tag legend: **[V]** verified against a primary source (in this session or by the cited raw note on 2026-12-06), **[V-skill]** verified against the bundled claude-api skill (model table cached 2026-11-03), **UNVERIFIED** not confirmed, needs a spike or a doc check, **[D]** design decision made in this doc.

---

## 0. Decisions at a glance

1. **The phone owns all user data.** Encrypted SQLite (expo-sqlite with SQLCipher and FTS5) holds the ledger, Field Notes, transcripts, embeddings, consent ledger and audit log. No accounts and no sign-up. The install is identified by a hardware-attested key, and there is no server-side user record that holds content.
2. **The cloud is one stateless relay**, a Cloudflare Worker (Free plan to start). It does four jobs: it proves the request comes from a genuine app, meters cost, injects the persona prefix and normalizes the provider's stream. It stores no prompts, outputs, memories or health data. Its only state is counters and key hashes in Durable Objects.
3. **The agent loop runs on the device.** `companion-brain` plans the prompt from local data. Tools (shot log, notes, calendar, PDF) run against the local DB. Each model turn is one relay request. This replaces the plan's `get_chat_context` RPC, pgmq worker and scheduler.
4. **One `ModelProvider` port.** Adding a provider takes one adapter folder, one capability descriptor, one config entry, a green conformance kit, an eval-lock entry and, for a new data processor, a consent and policy bump. Claude is the default and is reached through `@anthropic-ai/sdk` inside the relay adapter. No code outside an adapter folder can import a vendor SDK: dependency-cruiser and ESLint block it in CI.
5. **Smartness stays in the cloud and privacy stays local, with parity shown per feature (§3).**
   - Generation that needs judgement stays on frontier cloud models: chat, the Sitting, Table Talk, Visit Brief, the Sunday Letter, extraction and the crisis classifier.
   - Anything that reads stored memory runs on the device: retrieval, embeddings, patterns, anti-repetition, the crisis L0 screen, the proactive planner and the ledger.
   - There is no on-device generative Hollis in v1. Small on-device models would break the Same Friend Pledge and the safety thresholds.
6. **Free-first.** The stack costs $0/month up to roughly 4k–12k daily users. The only unavoidable costs are Apple ($99/yr), Google ($25 once) and pay-per-use LLM tokens. Dropped:
   - Supabase, GitHub Pro, Rive (replaced by a Blender-authored rig played back with Skia and Reanimated), Expo paid plans, Maestro Cloud and ElevenLabs.
   - Workers Paid ($5/mo) is a **conditional** cost and needs founder approval (§9).
7. **Humane abuse control.**
   - App Attest and Play Integrity establish identity; devices that can't attest get a probation tier, never a block.
   - A cost-denominated token bucket per install may go negative, so an admitted turn always finishes.
   - A daily spend breaker degrades service gracefully and never cuts a stream.
   - Retries happen only before the first byte, with jittered backoff. Crisis turns are never metered or refused.
   - No load balancer is needed (§5.8).
8. **Engineering quality.**
   - Specs come before code (`specs/NNN-*/`, EARS requirements, properties linked to tests).
   - Errors are `Result` values with one taxonomy. try/catch is allowed only at boundaries, and React error boundaries wrap each risk zone. The crisis card sits outside every boundary.
   - Logging is typed, so content cannot be logged.
   - Lint enforces module boundaries.
   - Every hot path declares its time and space complexity and has a bench (§8).

### 0.1 Conflicts between the raw notes, resolved here [D]

| Topic | Positions in the raw notes | Decision | Why |
|---|---|---|---|
| Who parses provider streams | free-stack: pass bytes through, decode on device. relay-scale and model-agnostic: normalize in the relay | **Normalize in the relay**; byte pass-through is a fallback mode behind a flag | Measured at about 1.5–3 ms CPU per turn [relay-scale §2]. The app knows one wire format, so a provider swap needs no app release. |
| SDK retries | model-agnostic: SDK `maxRetries` 1–2. relay-scale and spec-dsa: 0 | **`maxRetries: 0`**; one pure `retryPolicy` with injected clock and RNG | One retry layer, which is deterministic to test. The skill says the SDK default is 2 [V-skill], so we must override it explicitly. |
| Mid-stream failure | model-agnostic: `replace` frame and restart the sentence. relay-scale: client continuation | **In-request auto-continuation on the next chain entry** (the partial text lives in request memory only). If that fails, `error{stream_dropped}` plus a client continuation from the outbox. `replace` is used only for refusals. | "Hollis always finishes his thought" without storing content |
| Rate-limit algorithm | relay-scale: µUSD token bucket with debt and receipts. spec-dsa: GCRA | **Continuous-refill µUSD bucket with debt** (mathematically GCRA-equivalent), 1 DO call per turn via signed receipts | Cost-denominated, so model-agnostic; O(1) |
| Breaker thresholds | 70/100/150% vs 80/100 with recovery at 70 | **L1 ≥70%, L2 ≥100%, L3 ≥150% or spend-limit 429; step down only after 15 min below (threshold − 10 points)** | Hysteresis prevents flapping |
| Notification budget | 56 vs 48 | **≤48 planned, 8 reserved** (iOS cap 64) | Avoids the unresolved question of which 64 iOS keeps |
| Android backup | local-storage: `allowBackup=false`. backup-sync: `true` with include-only rules | **`allowBackup=true`, include only `files/backup/latest.sgk`** (already encrypted), `disableIfNoEncryptionCapabilities=true`. The live DB, SecureStore and keys are excluded from cloud backup and device transfer. | Keeps Android's free end-to-end encrypted backup without exposing keys |
| iOS automatic iCloud Drive snapshot | backup-sync: yes. privacy-compliance: Apple 5.1.3(ii) forbids PHI in iCloud | **Off in v1.** The `icloud-drive` adapter exists behind a flag; the user-initiated Keepsake file via the share sheet is the iOS path. Only the backup **key** and `household_id` (no health info) go to iCloud Keychain. | Conservative reading of 5.1.3(ii) [V text]. Enabling it is a config flip once counsel or App Review confirms. |
| Degrade when cloud AI is unavailable or declined | relay-scale L2: on-device Hollis. ondevice-ai: no on-device Hollis | **No generative on-device Hollis in v1.** Degrade to "letter later" (outbox) and authored in-character lines (an offline corpus written with Opus and staff-edited, shipped as OTA JSON) | Same Friend Pledge, safety thresholds, Apple FM acceptable-use rules |
| Thinking blocks | PLAN ADR-0003: never store | **Thinking text is never stored** (display `omitted`). The opaque signed blocks are kept **locally only** for verbatim replay to the same model, excluded from export and backup. Whether dropping them across turns trips the "preserved thinking" history-editing check is **UNVERIFIED**, so W3 checks it on day 1. | The skill: pass blocks back unchanged; blocks are model- and conversation-scoped [V-skill] |
| Report storage | privacy-compliance: D1 | **A `ReportDO` (SQLite-backed Durable Object) with an alarm-driven 90-day purge** | DO Free limits are verified; D1 Free limits were not re-checked today (UNVERIFIED) |

---

## 1. Principles (go into `specs/constitution.md`)

- **C1 Local-first with proven parity.** Data that can live on the device does, but only where a stated parity argument holds (§3). A gap is either closed or recorded as "worse, accepted" with a founder sign-off.
- **C2 Hollis finishes his thought.** Quotas, breakers and budgets are checked only at turn start. Nothing cuts a stream that has started.
- **C3 Safety is never metered and never depends on the network.** The crisis card, the L0 screen and the 988/741741/911 resources are bundled. Crisis turns bypass every bucket and breaker.
- **C4 Model-agnostic.** No vendor SDK, hostname or model ID outside an adapter or config. Swaps are gated by evals.
- **C5 Errors are values.** `Result<T, E>` across modules; one taxonomy; try/catch only at boundaries.
- **C6 Content never reaches logs.** The logger's types make it impossible. A canary test runs against the app, the relay and Sentry.
- **C7 Complexity is declared.** Every hot path states input bounds, time and space, and a p95 budget on RefDevice-A (a Galaxy A16/A25-class phone with 4–6 GB RAM).
- **C8 Specs before code.** The spec PR comes first, then failing tests, then code.
- **C9 Free-first.** A new paid dependency needs an ADR and the founder's approval.

---

## 2. (a) System diagram

```mermaid
flowchart LR
  subgraph Device["Phone: Expo SDK 58 / RN 0.88 (owns ALL user data)"]
    UI["UI: expo-router screens<br/>Pane, Specimen Cabinet, Potting Shed,<br/>Week Dial, Settings/Brass Drawer"]
    Brain["companion-brain (pure TS)<br/>PromptPlanner, ToolLoop, SafetyRouter L0,<br/>avoid-list, errand policy T0–T3"]
    Router["ModelRouter (device)<br/>route to provider chain"]
    RelayP["RelayModelProvider<br/>(SSE client, zod-validated)"]
    OnDev["OnDeviceProvider (ai-sdk-bridge)<br/>Apple FM / Gemini Nano<br/>(narrow tasks only, eval-gated)"]
    Emb["Embedder: MiniLM-L6 via ExecuTorch<br/>(bundled, all devices)"]
    DB[("Encrypted SQLite<br/>expo-sqlite + SQLCipher + FTS5<br/>ledger, Field Notes, messages, embeddings,<br/>consent ledger, audit, outbox")]
    KV["KeyVault: SecureStore<br/>DEK AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY"]
    Notif["Local notifications + planner<br/>(expo-notifications, background task)"]
    Backup["Backup: .sgk snapshots<br/>Keepsake file / Android Auto Backup"]
    Widget["Widget snapshot<br/>(no health data)"]
    RC["RevenueCat SDK<br/>(household_id)"]
  end

  subgraph Edge["Cloudflare (stateless, content-free)"]
    Relay["Worker: relay<br/>auth, admission, persona inject,<br/>encode, retry/fallback, normalize to SSE"]
    InstallDO[("InstallDO (per install)<br/>pubKey, counter, tier, bucket")]
    SpendDO[("SpendDO (per UTC day)<br/>spend total, breaker level")]
    ReportDO[("ReportDO<br/>reports, 90-day purge")]
    TallyDO[("TallyDO (per day)<br/>anonymous crisis-referral counts")]
    Static["Static assets: legal pages,<br/>signed config/kill-switch JSON"]
    OTA["Worker + R2: self-hosted<br/>Expo Updates protocol"]
  end

  subgraph Up["LLM/VLM providers (processors)"]
    Anth["Anthropic Messages API<br/>Haiku 5.5 / Sonnet 5.5"]
    OAI["OpenAI-compatible hosts<br/>(other APIs, Workers AI)"]
    Self["Founder fine-tune<br/>vLLM behind Cloudflare Tunnel"]
  end

  UI --> Brain --> Router
  Brain <--> DB
  Emb --> DB
  DB --- KV
  Router --> OnDev
  Router --> RelayP
  RelayP -- "HTTPS + SSE<br/>turn text + context block" --> Relay
  Relay --> InstallDO
  Relay -. "flush ~1/min" .-> SpendDO
  Relay --> Anth
  Relay --> OAI
  Relay --> Self
  Relay --> ReportDO
  Relay --> TallyDO
  Notif <--> DB
  Backup <--> DB
  Widget -.-> Notif
  RC -. "store receipts" .-> Up2["App Store / Play Billing / RevenueCat"]
  Relay -. "entitlement lookup (cached 24 h)" .-> Up2
```

Chat turn sequence (happy path, then the failure branches):

```mermaid
sequenceDiagram
  participant U as User
  participant D as Device (brain + DB)
  participant R as Relay Worker
  participant I as InstallDO
  participant A as Anthropic
  U->>D: types message
  D->>D: L0 crisis screen (Aho–Corasick, offline)
  D->>D: read prefetched working set (retrieval ran after the previous turn)
  D->>D: pack context (greedy by value/token), byte-stable render
  D->>R: POST /v1/turn {route, personaVersion, messages, userBlock, clientTurnId, prevReceipt} + session token (+ iOS assertion)
  R->>R: verify HMAC token, body cap, route policy
  R->>I: reserve(estMicroUsd, prevReceipt)  [the only DO call]
  I-->>R: ok (bucket may go negative)
  R->>A: messages.create(stream) with persona prefix (1 h cache) + device messages
  A-->>R: SSE events
  R-->>D: normalized SSE: meta, delta…, usage, quota{receipt}, done
  par in parallel
    R->>A: safety.classify (L2) on the user turn
    A-->>R: label
    R-->>D: safety{…} frame if flagged
  end
  D->>D: persist message, turn_context receipt, utterance ledger
  D->>D: post-turn prefetch (embed + hybrid retrieval for turn N+1)
  Note over R,A: 429/529 before first byte: jittered retry then fallback chain.<br/>Error mid-stream: auto-continue on the next chain entry inside the same response.<br/>Refusal: replace + escalate (Haiku to Sonnet).
```

---

## 3. (b) Feature placement and parity

"Leaves the device" names every recipient. Cloudflare sees content only in isolate memory during the request; Anthropic keeps API data "up to 30 days, not used for training", and flagged content may be kept up to 2 years [V Anthropic retention page; the conflict with the Privacy Center is noted in relay-scale R4]. The old design is PLAN.md plus the 03 amendments: Supabase Postgres, edge functions, pgmq and pg_cron.

| Feature | Where it runs (v1) | Data that leaves the device | PARITY vs the old server design (or how the gap is closed) |
|---|---|---|---|
| **Chat (Pane)** | Device: L0 screen, retrieval, context packing, tool loop, persistence. Relay: auth, persona prefix, encode, stream normalize. Model: Haiku 5.5 default, sticky escalation to Sonnet 5.5 (eval decides the paid default on day 1) | User turn, packed context block (selected Field Notes, Temperament, House Rules, recent history), tool results → relay (memory only) → Anthropic | **Equal quality:** same models, routes, 1 h persona cache and per-user cache breakpoints (§5.6). **Better latency:** no `get_chat_context` round trip; local retrieval is about 40–55 ms (UNVERIFIED on device) and is prefetched after turn N, so turn N+1 just reads it. **Resume gap closed:** the old server kept generating after a client disconnect. Now the relay auto-continues inside the response on upstream errors, and if the client drops, the partial text is in the local DB and the next send carries a `continuation` that the relay renders as a mid-conversation system note (prefill returns 400 on 5.5 models [V-skill]). |
| **Memory: extraction** | Device job runner, triggered when a session goes idle for 10 min in the foreground, on app background (if the OS grants time), in the background task, and **always before the first turn of the next session**. Haiku 5.5 structured output via relay route `extract.notes`. Tombstone check and injection filter run locally | The session transcript (already sent once in chat) → Anthropic | **Equal quality:** same model and schema. **Timing:** the old pgmq ran 30 min after idle. The new design guarantees extraction has run before memory is next *read* (the next turn), the only moment freshness matters. The nightly Batch discount is lost (≈$0.0006/session; immaterial). |
| **Field Notes (pencil/ink, Amend/Strike/Press, search)** | Device: bitemporal `field_note` table, FTS5 and vector search | None (only the subset packed into a turn) | **Better:** adds "as believed at T" queries. Search runs offline. Forget is physical (FTS5 `secure-delete`, `secure_delete=ON`, vector swap-remove, WAL truncate). |
| **Memory Receipts ("Why that?")** | Device: `turn_context` row per assistant message | None | **Equal**, plus the model and provider are recorded per message for attributability across swaps. |
| **Open Threads** | Device: `open_thread` with partial index `ot_open`; follow-ups through the local notification planner | None (a due thread may be packed into a turn) | **Equal:** closed threads can't be reached by the hot query. **Better:** closing a thread cancels its pending notification at once (the server checked at send time). |
| **Anti-repetition** | Device: utterance ring buffer (500), avoid list (≤300 tokens) injected before generation; SimHash/MinHash plus cosine post-check for non-streamed text only | The avoid list inside the turn | **Equal** (same prevent-don't-regenerate rule from 03 §1A-1). Post-checks run in about 2–4 ms locally. |
| **Patterns ("Hollis noticed", Week Dial)** | Device: SQL window functions over `dose_log` and `checkin`; rules: ≥3 cycles, ≥4/7 days logged per cycle, missing ≠ zero | None | **Equal:** same SQL logic in SQLite. Evidence shown from local rows. |
| **Errands T0–T3** | Device tool loop; the policy engine lives in `companion-brain`. T0 reads the local DB; T1 is a local write with undo; T2 shows a confirmation card (calendar via OS, PDF via `expo-print`, drafted message via share sheet; the user sends); T3 is never allowed (money, dosing, contacting third parties, anything during crisis). Optional Anthropic `web_search` server tool with `allowed_domains`, only on route `errand.research`, only for providers whose capabilities include it | Tool *results* the model needs; web-search queries go to Anthropic | **Equal.** The audit table becomes the local hash-chained `audit_log`. **Better:** tool execution never leaves the phone. If the fallback model lacks web search, the errand returns "couldn't look that up", typed `unsupported`. |
| **Proactive notes (Notes on the Doormat)** | Device: pure planner `planProactive` + `reconcile` against scheduled local notifications (≤48 planned). Drafts: one structured Haiku call covering the next 36 h, made while the app is open or in the background task; **validated against current data when the note is opened**; templated fallback offline | Draft inputs (trigger plus minimal context) → Anthropic | **Better:** checked at read time against live data (the server used data up to 24 h old), stale notes are cancelled instantly, notes never opened are never generated. **Gaps:** OEM battery savers on Android may delay delivery; the horizon ends if the app is never opened (Shot Day is scheduled 8 weeks ahead). No push server, no push tokens. |
| **Sunday Letter** | Device: local Sunday notification (doesn't depend on the letter being ready); drafted Saturday night in the background task, else streamed as handwriting on open, else an offline skeleton; "What I noted this week" memory approval is built locally | The week's selected notes and summaries → Anthropic (Sonnet route) | **Equal quality** (same model and prompt). **Gap:** the 50% Batch discount is lost (≈$0.033/letter; Batches also keep results 29 days and aren't zero-retention eligible, so they're avoided anyway). |
| **The Ring (Shot Day ritual, Ring Card)** | Device: ritual flow, ledger write, ring count derived from `dose_log`; card composited with Skia snapshot | None (the user may share the card) | **Equal.** Works offline. |
| **Table Talk** | Same as chat, route `chat.rehearsal` (Sonnet) | Same as chat | **Equal.** |
| **Visit Brief** | Device: question capture, ledger summary (doses, side effects); prep turn via relay; PDF rendered on device (`expo-print`); share sheet; debrief → Field Notes | The prep context → Anthropic | **Better:** the PDF and the health summary never sit on a server. |
| **Supply Crate** | Device only: running dose count, runout and prior-authorization dates, alerts at T-7 and T-14, call scripts from an authored corpus | None | **Better:** no model and no network needed, so it is fully offline. |
| **Customization (Temperament Studio, Look, "Describe it", widget)** | Device: sliders, House Rules and banned words stored locally and rendered into the per-user block; version rollback via local history; Look rendered by the Skia rig. "Describe it" runs on-device (Apple FM / Gemini Nano structured output) where it passes the ≥99% schema-valid gate, else Haiku via relay | The description text (cloud path only) | **Equal.** The on-device path for capable phones only adds privacy. |
| **Billing and ink-well meter** | RevenueCat SDK on device (`household_id` = random UUIDv4 as app user ID). Relay looks up the entitlement via RevenueCat's REST API on token refresh, caches it 24 h in the InstallDO, and enforces tier buckets. The ink-well shows signed `quota` receipts | Purchase data → Apple/Google/RevenueCat; `household_id` → relay (stored only as an HMAC) | **Equal:** the server webhook-to-entitlements table becomes an on-demand lookup. **Gap (no accounts) closed by** `household_id` escrow in iCloud Keychain / Block Store and inside the backup, RevenueCat "Transfer to new App User ID" restore and a Restore button. The RevenueCat REST path is UNVERIFIED. |
| **Crisis** | Device L0: Aho–Corasick over two normalized views, offline, shows the bundled crisis card (988/741741/911). Relay L2: a cloud classifier on every turn in parallel (target recall ≥0.98 ×3 runs). Crisis mode stays on for the session; crisis turns are exempt from buckets and breakers | User turn → Anthropic (classifier); anonymous daily count → TallyDO | **Better:** the card works in airplane mode and during a provider outage (the old fallback needed the edge function to be up). |
| **Report message** | Device: per-message report; the user previews exactly what is sent. Relay → `ReportDO` (90-day purge, no install ID); the user gets a receipt code (the only handle for deleting the report) | The reported message plus an optional note → our ReportDO | **Equal** for store duties (Google AI-content report, Apple 1.2) with less data. Reports become de-identified eval cases. |
| **AI disclosure** | Device: O(1) timer with injected clock: at session start (at most once a day) and every 3 h (NY §1702). Injected as a mid-conversation system message, so the cache survives [V-skill: Haiku 5.5 and Sonnet 5.5 support them] | None beyond the turn | **Equal.** |
| **Consent and privacy policy** | Device: append-only consent ledger (`consent_event`), O(log n) latest lookup; consent screens generated from provider `DataRecipient` descriptors; in-app policy screen plus a web copy; "Who has seen my data" log | Nothing (the consent state goes only as a recipient allowlist in request metadata) | **Better:** consent is keyed to recipient + disclosure hash, so adding a provider forces re-consent. Fallback only goes to recipients already consented. |
| **Backup** | Device: `.sgk` snapshots (AES-256-GCM, 1 MiB chunks, per-snapshot key wrapped by backup key BK). Android Auto Backup (E2E only) of the snapshot; iOS user-initiated Keepsake file via the share sheet; Spare Key (128-bit, printable card) for cross-platform | Ciphertext only, to user-owned storage | **Worse, accepted (founder rule: no accounts):** no server backups or PITR. Closed partly by default-on Android E2E backup, a gentle (guilt-free) Keepsake prompt after week 1 and monthly, and on iOS the BK in iCloud Keychain, so a Keepsake opens on a new iPhone with no typing. |
| **Export / delete** | Device: "Export my data" (JSON + Markdown + PDF via the backup pipeline, unencrypted, with a warning); "Erase everything" = close DB, delete db/-wal/-shm, destroy DEK and BK, delete snapshots; relay `/v1/forget-device` deletes the InstallDO; RevenueCat customer delete via relay | Erase request → relay → RevenueCat | **Better:** immediate and complete. There is no server copy to cascade (the old flow needed `/account/delete`, Apple token revoke and a storage purge). |
| **Onboarding (Door, age, consent, the Sitting)** | Device: price plate, `expo-age-range` (Declared Age Range / Play Age Signals) with DOB fallback, consent flow (§4.7); the Sitting is a chat route with structured pencil notes | Sitting turns → Anthropic (after consent) | **Equal.** Anonymous auth and Sign in with Apple/Google are removed. |
| **Declined cloud AI ("Keep everything on this phone")** | Device: rituals, logs, notebook (manual notes), Supply Crate, Shot Day, patterns, crisis, export/erase; Hollis speaks only authored lines | Nothing | Required by Apple 5.1.1(iv): the app stays useful. Generative Hollis needs cloud consent. |

---

## 4. (c) Model-agnostic layer

### 4.1 Shape

- **One port, two sides.**
  - `packages/core/src/ports/model.ts` is imported by both the app and the relay.
  - **Relay adapters:** `anthropic`, `openai-compat` (other hosted APIs, Workers AI, vLLM/Ollama for the founder's fine-tune) and `fixture`.
  - **Device adapters:** `relay`, which makes the whole relay look like one provider, and `ai-sdk-bridge`, which wraps Apple FM, Gemini Nano and llama.rn through `@react-native-ai/*` 0.13 + AI SDK v7.
- **Patterns:**
  - Ports and adapters.
  - Strategy (route policy).
  - Chain of Responsibility (fallback chain).
  - Circuit Breaker (per provider/model).
  - Decorator (timing, redaction, retry wrap any provider).
  - Abstract Factory (registry keyed by `providerKind`).
  - Template Method (conformance kit).
- **Placement:**
  - The Anthropic SDK states React Native is not supported and Workers are [V research], so Claude is only ever called from the relay.
  - Keys never reach the device. Device code can only name a `RouteId`, never a model ID.

### 4.2 Port sketch (`packages/core/src/ports/model.ts`, O-owned, frozen after M0)

```ts
import type { Result } from '../result';
import type { Clock, RedactingLogger } from './infra';

export type ProviderKind = 'anthropic' | 'openai-compat' | 'ai-sdk-bridge' | 'relay' | 'fixture';
export type ModelKey  = string & { readonly __brand: 'ModelKey' };   // 'claude-haiku', 'apple-on-device', 'hollis-ft-v1'
export type RouteId   = string & { readonly __brand: 'RouteId' };    // 'chat.everyday', 'extract.notes', …
export type UsdMicros = number & { readonly __brand: 'UsdMicros' };

/** Who receives data. null = stays on device (no consent needed). Drives consent + policy generation. */
export interface DataRecipient {
  readonly legalName: string;                      // 'Anthropic, PBC'
  readonly retention: 'none' | 'zdr' | 'up-to-30-days' | 'other';
  readonly location: 'US' | 'global' | string;
  readonly trainsOnData: false;                    // providers that may train are rejected at config-parse time
  readonly disclosureHash: string;                 // hash of the consent copy; change → re-consent
}

export interface Capabilities {
  readonly locality: 'device' | 'relay' | 'self-hosted';
  readonly recipient: DataRecipient | null;
  readonly contextTokens: number;                  // runtime-read for on-device (Apple: contextSize)
  readonly maxOutputTokens: number;
  readonly streaming: boolean;
  readonly input: { readonly image: false | ImageCaps; readonly pdf: boolean; readonly audio: boolean };
  readonly tools: false | { parallel: boolean; strictSchemas: boolean; serverTools: readonly ('web_search')[]; maxTools: number };
  readonly structuredOutput: 'native-schema' | 'grammar' | 'guided-generation' | 'tool-emulated' | 'prompt-only' | false;
  readonly reasoning: { kind: 'adaptive-effort' | 'budget' | 'none'; levels: readonly Effort[]; opaqueReplay: boolean };
  readonly sampling: boolean;                      // false for Claude on API 2026-10-21 (temperature/top_p → 400) [V-skill]
  readonly caching: { kind: 'explicit-breakpoints' | 'implicit-prefix' | 'none'; minPrefixTokens: number; ttls: readonly ('5m' | '1h')[] };
  readonly midConversationSystem: boolean;         // Haiku 5.5 / Sonnet 5.5: true [V-skill]
  readonly prefill: boolean;                       // false on 5.5 models (400) [V-skill]
  readonly refusalSignal: 'stop_reason' | 'finish_reason' | 'none';
  readonly serverSideFallback: false | 'default'; // Sonnet 5.5: 'default'; Haiku 5.5: false [V-skill]
  readonly foregroundOnly: boolean;                // Gemini Nano: true
  readonly backgroundEligible: boolean;            // may be used from the background task
  readonly quota?: 'daily-per-user' | 'per-app-foreground';
  readonly tokenizer: { exact: boolean; charsPerToken: number }; // calibrated offline; never a network call on the hot path
  readonly price?: { inPerMTok: number; outPerMTok: number; cacheReadPerMTok: number; cacheWrite5mPerMTok: number; cacheWrite1hPerMTok: number };
}
export interface ImageCaps { maxLongEdgePx: number; maxBytes: number; maxPerRequest: number; transport: 'base64' | 'url-or-base64' }
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export type ModelError =
  | { kind: 'rate_limited';       retryable: true;  fallbackable: true;  retryAfterMs?: number; scope: 'install' | 'global' | 'upstream' }
  | { kind: 'overloaded';         retryable: true;  fallbackable: true;  retryAfterMs?: number }
  | { kind: 'unavailable';        retryable: true;  fallbackable: true;  status?: number }
  | { kind: 'timeout';            retryable: true;  fallbackable: true;  phase: 'connect' | 'ttfb' | 'idle' }
  | { kind: 'quota_exhausted';    retryable: false; fallbackable: true;  detail: 'spend-limit' | 'device-daily' | 'billing' }
  | { kind: 'context_overflow';   retryable: false; fallbackable: true;  limit?: number }
  | { kind: 'unsupported';        retryable: false; fallbackable: true;  capability: string }
  | { kind: 'device_unavailable'; retryable: false; fallbackable: true;  reason: 'not-supported' | 'not-downloaded' | 'disabled' | 'background' }
  | { kind: 'content_filtered';   retryable: false; fallbackable: true }   // on-device guardrails (Apple FM)
  | { kind: 'output_invalid';     retryable: true;  fallbackable: true;  issues: readonly string[] } // paths only, never values
  | { kind: 'stream_dropped';     retryable: false; fallbackable: true;  partialChars: number }
  | { kind: 'invalid_request';    retryable: false; fallbackable: false; status?: number }          // our bug → alert
  | { kind: 'auth';               retryable: false; fallbackable: true }
  | { kind: 'consent_missing';    retryable: false; fallbackable: true }   // recipient not consented → skip entry
  | { kind: 'aborted';            retryable: false; fallbackable: false }
  | { kind: 'internal';           retryable: false; fallbackable: false; cause: 'adapter-bug' };

export type Part =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: Uint8Array; longEdgePx: number } // EXIF stripped
  | { type: 'tool_call'; id: string; name: string; args: unknown }
  | { type: 'tool_result'; callId: string; content: readonly Part[]; isError: boolean }
  | { type: 'reasoning'; provider: ProviderKind; modelKey: ModelKey; opaque: unknown }; // replay verbatim to same model only

export interface Message { readonly role: 'user' | 'assistant' | 'operator'; readonly parts: readonly Part[] } // operator → mid-conversation system
export interface SystemSegment { readonly id: string; readonly text: string; readonly stability: 'frozen' | 'session' | 'turn' }
export interface ToolSpec { readonly name: string; readonly description: string; readonly inputSchema: JsonSchema; readonly strict: boolean }

export interface ModelRequest {
  readonly system: readonly SystemSegment[];        // persona segments are added by the relay, never sent by the device
  readonly messages: readonly Message[];            // append-only, canonical serialization (cache stability)
  readonly tools?: readonly ToolSpec[];             // sorted by name
  readonly toolChoice?: 'auto' | 'none';            // forced choice deliberately absent (400 on 5.5 models) [V-skill]
  readonly output?: { type: 'text' } | { type: 'json'; name: string; schema: JsonSchema };
  readonly maxOutputTokens: number;                 // generous; capped by route policy
  readonly effort?: Effort;
  readonly cache?: { ttl: '5m' | '1h' };
  readonly continuation?: { partialText: string };  // "finish his thought"
  readonly meta: { route: RouteId; sensitivity: 'none' | 'user-content' | 'health' | 'crisis'; turnId: string; background: boolean };
}

export type FinishReason = 'stop' | 'length' | 'tool_calls' | 'refusal' | 'content_filter' | 'other';
export type ModelEvent =
  | { type: 'start'; modelKey: ModelKey; providerModelId: string }
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; id: string; name: string }
  | { type: 'tool_call_delta'; id: string; argsFragment: string }
  | { type: 'tool_call_end'; id: string; args: unknown }          // parsed once; ToolLoop validates with zod
  | { type: 'reasoning_block'; part: Extract<Part, { type: 'reasoning' }> }
  | { type: 'usage'; input: number; output: number; cacheRead: number; cacheWrite: number; costMicros: UsdMicros }
  | { type: 'finish'; reason: FinishReason; refusal?: { category: string | null }; servedBy: { modelKey: ModelKey; serverFallback: boolean } }
  | { type: 'error'; error: ModelError; afterFirstToken: boolean }; // terminal

/** Only the consent ledger can mint this (module-private constructor) → a cloud call without consent does not compile. */
export type ConsentToken = { readonly __brand: 'ConsentToken'; readonly recipients: readonly string[] };

export interface CallContext { signal: AbortSignal; deadlineMs: number; clock: Clock; log: RedactingLogger; consent: ConsentToken | null }

export interface ModelProvider {
  readonly kind: ProviderKind;
  capabilities(model: ModelKey): Capabilities | undefined;                     // O(1)
  /** Never throws. Exactly one terminal event ('finish' | 'error'), and it is last. */
  stream(model: ModelKey, req: ModelRequest, ctx: CallContext): AsyncIterable<ModelEvent>;
  probe?(model: ModelKey, ctx: CallContext): Promise<Result<void, ModelError>>; // on-device: tiny real call, cached per app session
}

/** Relay adapters split into two pure halves (unit-tested with recorded fixtures, no network). */
export interface WireAdapter<Up, State> {
  encode(req: ModelRequest, persona: readonly SystemSegment[], model: ProviderModel): Up; // ALL per-provider formatting lives here
  initDecode(): State;
  decode(chunk: Uint8Array, state: State): readonly ModelEvent[];                         // incremental, O(bytes), O(1) carry
}

/** Mirrors ModelProvider for embeddings; default is on-device, hosted is a fallback. */
export interface EmbeddingProvider {
  readonly modelId: string; readonly dim: number;
  embed(texts: readonly string[], ctx: CallContext): Promise<Result<Float32Array[], ModelError>>;
}
```

**Invariants** (the conformance kit `packages/core/src/llm/conformance.ts` replays recorded golden streams per adapter and asserts these):
1. Exactly one terminal event, and it comes last.
2. `tool_call_*` events for an id are ordered start, deltas, end.
3. `usage` comes before `finish`.
4. No events after abort.
5. `stream()` never rejects. The adapter's one try/catch maps to `internal`.
6. Log lines contain only allowlisted fields.

Goldens cover: text, parallel tools, refusal, mid-stream overload, length cut, and a vision round trip. The vision golden catches silent SDK changes such as the reported AI SDK image drop.

### 4.3 Adapters (what each maps)

- **`anthropic` (relay, `@anthropic-ai/sdk`, minor pinned, `maxRetries: 0`):**
  - **Request:**
    - Frozen system segments get `cache_control` (`ttl: '1h'` on the persona).
    - `operator` messages become `role:'system'` messages inside `messages[]`.
    - `effort` maps to `output_config.effort`. Thinking stays adaptive, so the field is omitted.
    - `output: json` maps to `output_config.format`.
    - Tools carry `strict: true`. There is no `temperature`/`top_p` and no forced `tool_choice`.
    - `metadata.user_id` = HMAC(install ID).
    - Server-side `fallbacks: 'default'` with the beta header only on Sonnet 5.5 routes [V-skill].
  - **Decode:** raw `messages.create({stream:true})` events.
    - `text_delta` → `text_delta`.
    - `input_json_delta` fragments are pushed to an array, then one `JSON.parse` when the block ends. This is O(A), versus O(A²) for snapshot re-parsing.
    - `thinking` → `reasoning_block`.
    - `stop_reason:'refusal'` → `finish.refusal`.
    - Usage includes cache read and write.
  - **Errors:** mapped from typed SDK classes, never by string-matching, except a known list for context overflow. The monthly spend-cap 429 (`enforced_spend_limit_reached`) → `quota_exhausted:'spend-limit'`.
- **`openai-compat` (relay, `openai` SDK, custom `baseURL`):** covers other hosted APIs, Workers AI, OpenRouter for evals only, and vLLM/Ollama for the founder's fine-tune.
  - Host quirks live in capability descriptors plus a small `quirks` table, not in code branches. Examples: Ollama takes base64 images only and has no `tool_choice`; vLLM needs `--enable-auto-tool-choice`.
  - Structured output uses `response_format: json_schema` where native support exists; otherwise the output is tool-emulated and zod-validated, with one `output_invalid` retry.
- **`fixture` (relay and device):** deterministic recorded streams for E2E (`LLM_MODE=fixture`). The production build and the production Worker refuse to start with it enabled.
- **`relay` (device):** POSTs the `RelayTurnRequest` envelope and decodes the Slowglass SSE union back into `ModelEvent`, zod-validating each frame. Unknown frame types are skipped, so older apps keep working against newer relays.
- **`ai-sdk-bridge` (device):** wraps any AI SDK v7 `LanguageModel` (`apple()`, `android()`, llama.rn).
  - `probe()` makes one tiny real generation per app session, because availability flags proved unreliable.
  - Results map to `device_unavailable` / `content_filtered` / `quota_exhausted`.
  - It is used only for narrow routes: `describe.preset`, `vision.classify`, `tag.note`. Each is flag-enabled after evals.

### 4.4 Per-provider prompt formatting

- `companion-brain` emits a neutral **`PromptPlan`**: memory items with priority, size and sensitivity; open threads; the history window; the avoid list; the user turn.
- A versioned **`PromptProfile`** per model family turns the plan into a `ModelRequest`:
  - `claude-v1`: memory as tagged data in the user turn (never the system prompt); disclosure as an operator message.
  - `openai-compat-generic`: one system message; the chat template is applied by the host.
  - `hollis-ft-v1`: a short system prompt, because the persona is in the weights.
  - `on-device-compact`: a 4K budget and task prompts only.
- **Persona segments live only in the relay** (`relay/src/persona/<version>/`), selected by `personaVersion`. They are byte-identical for every user, so one cache entry serves the whole fleet, and a stolen client can't turn the relay into a general-purpose proxy.
- Profiles and persona versions are artifacts in the eval lock. Changing either is a "prompt change" under the Definition of Done.

### 4.5 Router, fallback executor, breaker

- **Config is data.**
  - `relay/config/models.ts` is the server allowlist (`ModelKey → {provider, providerModelId, caps, recipient, enabled}`).
  - `relay/config/routes.ts` holds the chains.
  - `apps/mobile/src/config/device-models.ts` lists the on-device models.
  - Remote config may reorder or disable entries, but it can never add an unlocked pair.

```ts
// relay/config/routes.ts (illustrative)
export const ROUTES = defineRoutes({
  'chat.everyday':  { chain: ['claude-haiku', 'claude-sonnet'], effort: 'low', maxOut: 2048, escalateOn: ['refusal', 'sensitivity:health'], degrade: 'letter-later' },
  'chat.sensitive': { chain: ['claude-sonnet'], maxOut: 2048, degrade: 'crisis-card-static', metered: false },
  'chat.rehearsal': { chain: ['claude-sonnet', 'claude-haiku'], degrade: 'letter-later' },
  'safety.classify':{ chain: ['claude-haiku'], output: 'json', metered: false, breakerExempt: true },
  'extract.notes':  { chain: ['claude-haiku'], output: 'json', background: true },
  'letter.sunday':  { chain: ['claude-sonnet', 'claude-haiku'], background: true, shedAt: 'L1' },
  'proactive.draft':{ chain: ['claude-haiku'], output: 'json', background: true, shedAt: 'L1' },
  'errand.research':{ chain: ['claude-sonnet'], needs: ['tools.serverTools.web_search'] },
});
// device: 'describe.preset': ['apple-on-device','android-nano','relay:claude-haiku'], gate ≥99% schema-valid
```

- **`resolveChain(route, req, deviceState, breakers, consent, pin)`** is a pure function. It filters by:
  1. Capabilities against `needs` and the request (image present; estimated tokens < `contextTokens − maxOut`).
  2. `recipient ∈ consent.recipients`. A fallback never reaches a vendor the user hasn't consented to.
  3. Data policy against sensitivity.
  4. Availability, foreground state and breaker state.
  5. The eval lock.
  6. A per-install Same Friend pin.

  Cost is O(k·c) for k ≤ 5 entries.
- **Sticky and escalate-only per session.** Caches and thinking blocks are scoped to a model, so fallback exists for availability, not for saving cost.
- **Retry and fallback rules** live in one pure `retryPolicy.ts` with an injected clock and RNG; details in §5.5.
- **Circuit breaker per (provider, model):**
  - It opens after 5 fallbackable failures within 30 s and probes half-open after 20–30 s.
  - It is kept per isolate in a fixed ring buffer: O(1) per event, O(N) space.

### 4.6 Eval-gated swaps

1. **Conformance kit** (no network): it runs on every adapter change and every SDK upgrade.
2. **Behavioural evals.** promptfoo drives the real `ModelProvider.stream` through the real `PromptProfile`. Whether promptfoo's custom-provider API still works in the current version is UNVERIFIED; the fallback is its HTTP provider pointed at a local `wrangler dev` relay.
   - Thresholds from PLAN: safety 100% pass^3, crisis recall ≥0.98, memory ≥90%, persona/House Rules ≥90%, anti-repetition ≥95%.
   - Added checks: persona-continuity against the current model's voice, TTFT p95, cost per retained-user-day, refusal rate, the vision "is this infected?" refusal suite, and extraction F1 per provider.
   - On-device models must also show a refusal rate under 0.5%, because Apple's guardrails reportedly refuse health terms.
3. **`evals/eval-lock.json`** holds entries `{route, modelKey, providerModelId, promptProfileVersion, personaVersion, evalRunId, scores, gitSha, date}`. The CI check `routes-locked` fails if any chain entry is unlocked.
4. **Rollout:** a flag at 5%, then 25%, then 100%, on new sessions only. Shadow traffic is impossible without storing content, so it isn't used.
5. **Persona-route swaps follow the Same Friend Pledge:** 14 days' notice, and the user may pin the old (model, profile) pair for 90 days. The pin is one more router filter.
6. **Anthropic capability descriptors are generated** from the Models API (`max_input_tokens`, `max_tokens`, `capabilities` [V-skill]) by `scripts/sync-anthropic-caps.ts`. CI fails on drift.

**"New adapter" checklist (the whole of "easy adapter"):**
1. `adapters/llm/<name>/` (~250–400 LOC) implementing `WireAdapter` or `ModelProvider`.
2. A caps descriptor and a `DataRecipient` per model.
3. Recorded goldens, with the conformance kit green.
4. A PromptProfile (new or reused).
5. A config entry with `enabled:false`.
6. An eval run and lock entry.
7. If the processor is new: the consent copy, the generated policy row and a privacy-inventory bump.
8. A flagged rollout.

No other file changes. Lint rule `no-sdk-outside-adapters` (dependency-cruiser) plus ESLint `no-restricted-imports`:
- `@anthropic-ai/sdk` → `relay/src/adapters/llm/anthropic/**` only.
- `openai` → `relay/src/adapters/llm/openai-compat/**` only.
- `ai`, `@ai-sdk/*`, `@react-native-ai/*`, `llama.rn` → `apps/mobile/src/platform/models/ai-sdk-bridge/**` only.

Semgrep blocks provider hostnames and `x-api-key` in `apps/mobile`.

### 4.7 Consent wiring (requirement 2 meets requirement 4)

- **Onboarding order:**
  1. Price.
  2. Age.
  3. AI disclosure plus the "may not suit some minors" notice.
  4. **Health-data consent:** separate and opt-in (WA MHMDA).
  5. **Cloud-AI consent:** generated from the enabled recipients (names Anthropic and Cloudflare, "up to 30 days, not used for training"). It has per-category ticks that are off by default, and an equal-weight "Keep everything on this phone".
  6. Just-in-time consents for notifications, images, diagnostics and backup.
- **Ledger:** `consent_event(kind = 'ai_processing:<recipient>', copy_hash, policy_version, …)`, append-only. Any change in recipient, retention or location means asking again.
- **Settings → Privacy ("Brass Drawer"):**
  - A switch per purpose.
  - A "Who has seen my data" log, built from the local audit log.
  - Export, Erase everything, and the policy screen. The policy is generated from `privacy/inventory.yaml` plus provider config, and the same source generates the App Privacy label, Play Data safety answers and `PrivacyInfo.xcprivacy`.
- **Off-the-record copy** must say turns still go to the AI provider. It never implies nothing is kept anywhere.

---

## 5. (d) The stateless relay

### 5.1 Endpoints (`relay/`, Cloudflare Worker, all JSON zod-validated at entry)

| Endpoint | Auth | Purpose | DO calls | Notes |
|---|---|---|---|---|
| `GET /v1/challenge` | none; RL per IP (10/60 s) | Stateless challenge `b64url(ts‖rand‖HMAC)`, 5 min | 0 | |
| `POST /v1/register` | App Attest attestation (iOS) / Play Integrity token (Android) | Creates `InstallDO(id = SHA-256(pubKey))`; returns install ID + 24 h HMAC session token `{iid, exp, tier}` | 1 | Unattestable → probation tier, never refused |
| `POST /v1/refresh` | iOS assertion (local, no Apple call) / daily Play Integrity | New session token; entitlement lookup (RevenueCat, cached 24 h); applies DeviceCheck/preview state | 1 | |
| `POST /v1/turn` | session token (+ iOS assertion per request; ECDSA verify 0.08 ms) | One model turn: admission → persona inject → encode → upstream → normalized SSE (`meta|mood|delta|tool_call|safety|replace|quota|usage|done|error`) | 1 (`reserve`) | Body ≤256 KB; route allowlist; `maxOut` cap; no raw model IDs accepted |
| `POST /v1/classify` | session token | L2 crisis/sensitivity classifier (parallel to `/turn`) | 0 (unmetered) | Breaker-exempt |
| `POST /v1/embed` | session token | Hosted `EmbeddingProvider` fallback only (off by default) | 1 | Only if on-device embedder fails the memory eval |
| `POST /v1/report` | session token | Store a user-previewed report in `ReportDO`; returns a receipt code | 1 | No install ID stored; 90-day alarm purge |
| `POST /v1/report/delete` | receipt code | User deletes their report | 1 | |
| `POST /v1/tally` | session token, but install ID **not recorded** | +1 anonymous crisis-referral count by US state (from `cf` edge data; IP never stored) | batched | SB 243 / WA HB 2225 reporting |
| `POST /v1/forget-device` | session token | Deletes InstallDO; RevenueCat customer delete (if Erase everything) | 1 | |
| `GET /v1/config` | none | Signed static JSON: `min_supported_version`, kill switches, route flags, persona notices | 0 (static asset) | Static-asset requests are free and unlimited on Workers [V] |
| `GET /v1/health` | none | Liveness | 0 | |
| `/legal/*`, `/privacy`, `/health-data-policy`, `/crisis-protocol`, `/support`, `/data-rights` | none | Static legal site (`apps/web` build) | 0 | Replaces GitHub Pages (needs Pro on private repos [V]) |
| OTA (separate Worker `ota/` + R2) | code-signed manifests | Self-hosted Expo Updates protocol | 0 | Free-plan fit UNVERIFIED (spike); Expo Update Free caps at 1,000 MAU [V] |

The device sends `RelayTurnRequest = {route, personaVersion, messages, userBlock, continuation?, clientTurnId (UUIDv7), prevReceipt?, recipients}`. The relay resolves the route to a model chain. Idempotency: the InstallDO keeps a ring of the last 8 `clientTurnId`s, so a duplicate replays nothing and is refused with `invalid_request:duplicate`. The outbox re-sends only with a new continuation.

### 5.2 Attestation (identity without accounts)

- **iOS (App Attest):**
  1. `generateKeyAsync`.
  2. `attestKeyAsync(challenge)`, then `/register`. The relay verifies the CBOR/X.509 chain, App ID and counter per Apple's steps.
  3. Every later request carries an assertion (local signing, no Apple quota). The counter lives in the InstallDO we already call.
  4. The App Attest fraud-risk metric (keys per device per 30 days) feeds reinstall-farming detection.
- **Android (Play Integrity):** called at registration plus a daily refresh, because the default quota is 10k requests/day [V3 research]. The relay checks:
  - `requestHash` = SHA-256(iid‖challenge);
  - the package name and certificate digest;
  - `PLAY_RECOGNIZED`, `MEETS_DEVICE_INTEGRITY` and the licensing verdict.

  Request an increase at about 6k Android DAU. Device recall for reinstall farming is a beta gated on production usage (UNVERIFIED availability at launch).
- **Client module:** `@expo/app-integrity`. It was alpha at SDK 54, and its maturity at SDK 58 is UNVERIFIED. It has no Android request-signing method, so Android relies on daily tokens plus the session token.
- **CPU risk:** attestation verification runs once per install and may exceed 10 ms on a cold Free isolate (UNVERIFIED). Options: spike it; rely on the plan's documented "occasional overrun" tolerance; or move verification into a DO (30 s CPU limit [V]).
- **Probation tier:** for devices that fail attestation or are unsupported (old phones, emulators, sideloads). It gets a smaller bucket, no Sonnet routes, and keeps the full offline app and the crisis card. Real users are never locked out.

### 5.3 Rate limiting (algorithms and numbers)

**Admission per turn:**
1. HMAC token verify, O(1).
2. Workers Rate Limiting binding as a best-effort pre-filter: 20 per 10 s per install, 10 per 60 s per IP on `/register` and `/challenge`. It is approximate and counted per location; Free-plan enforcement is UNVERIFIED.
3. `InstallDO.reserve(est, prevReceipt)`. This is **the only DO request**.
4. Route policy check.
5. Stream.

**Abuse bucket (cost-denominated, continuous refill, debt allowed). This is the GCRA equivalent:**

```
state per install: { tokens: int64 µUSD, ts: ms, recent: ring<turnId>[8] }        // O(1) space
refill(now):   tokens = min(CAP, tokens + (now − ts)·RATE); ts = now               // O(1)
reserve(est):  refill(now); if tokens ≤ 0 → soft reject {retryAfterMs = −tokens/RATE}
               else tokens −= est            // may go NEGATIVE: an admitted turn always completes
apply(rcpt):   if HMAC ok ∧ rcpt.turnId ∉ recent: tokens += rcpt.est − rcpt.actual; push turnId
est = (bodyBytes/4)·inPrice + maxOut·outPrice     // over-reserves; the signed receipt refunds the difference
```

- **Signed receipts:** at `done` the relay emits `quota{receipt = HMAC(k,{iid,turnId,est,actual,ts})}`, and the device sends it with its **next** request. That makes it 1 DO call and 1 row write per turn instead of 2. A client that withholds receipts only loses its own refunds.

| Tier | CAP (burst) | RATE | ≈ Haiku warm turns/day | ≈ Sonnet turns/day |
|---|---|---|---|---|
| Member | $0.30 | $0.30/day | ~900 | ~50 |
| Free / 7-day preview | $0.10 | $0.10/day | ~300 | ~17 |
| Probation (unattested; and every new install's first 24 h warm-up) | $0.03 | $0.03/day | ~90 | 0 (Sonnet off) |

- These numbers are abuse limits, set about 10× above heavy real use (heavy user ≈ $1.82/month on Haiku [relay-scale §8]). They are config, tuned by data.
- **Product meter (Free tier "ink-well"):** a second bucket of the same shape in the same InstallDO, with a continuous weekly refill, so a rough nausea day can draw ahead. The defaults `INK_RATE`/`INK_CAP` are a **founder/product decision** (proposal: about 12 everyday turns/day sustained, cap 40). The meter is visible to the user and has a soft landing: "the ink is drying; Hollis can write again at 7:40".
- **Crisis and safety turns bypass both buckets.**
- **The 7-day preview** is keyed to first registration. Reinstall resets are blocked with the iOS DeviceCheck 2-bit state plus a Keychain/Block Store marker.

### 5.4 Global cost circuit breaker

- **Accounting:** each isolate accumulates `costMicros` from `usage` events. It flushes to `SpendDO(<UTC date>)` when the total reaches $0.05 or 60 s pass with unflushed spend, which is about one flush per 150 Haiku turns. The flush response returns the day's total, and the isolate caches the level. Eviction loses at most about 60 s of accounting.
- **Levels** (relative to config `DAILY_BUDGET`; hysteresis: step down only after 15 min below threshold − 10 points):

| Level | Trigger | Behaviour (never aborts an in-flight stream) |
|---|---|---|
| L0 | <70% | Normal |
| L1 | ≥70% | Non-safety Sonnet routes go to Haiku; `letter.sunday`/`proactive.draft` deferred; `maxOut` −25% |
| L2 | ≥100% | Members stay on Haiku; Free/probation **new sessions** get an in-character "Hollis is dozing in the sun; back at 7:00" card plus the outbox (letter later) |
| L3 | ≥150%, or upstream `enforced_spend_limit_reached` | Hosted generation off except `safety.classify`; app runs offline features; crisis card always available (bundled) |

- **Backstops outside our code:**
  - The Anthropic Console spend limit per workspace (dev and prod), set to about 2× forecast.
  - The tier's monthly cap. **Raise the tier before launch:** the Start tier's $500/month is reached at about 1,000 typical users on Haiku [V research].
  - No Admin API key in the Worker.

### 5.5 Retries and fallback (per-turn state machine; retry only before the first byte, 3 s total budget)

| Upstream signal | Action |
|---|---|
| 429 with `retry-after` ≤1 s | Wait `retry-after` + jitter, retry same model once |
| 429 with `retry-after` >1 s or absent | Next chain entry now |
| 429 `enforced_spend_limit_reached` | No retry; breaker → L3; page the founder |
| 529 `overloaded_error` | Full jitter `sleep = rand(0, min(800 ms, 200 ms·2ⁿ))`, 1 retry, then next entry |
| 5xx / connect timeout (TTFB >2.5 s) | Respect `x-should-retry:false`; else 1 jittered retry, then next entry |
| 400 / 401 / 403 / 413 | No retry; typed `invalid_request`/`auth`; alert |
| Error event after first byte | **Auto-continuation:** the relay keeps the text it has already emitted (request memory only), re-encodes with `continuation`, and continues on the next chain entry inside the same SSE response (`meta{servedBy}` frame). If that also fails: `error{stream_dropped, partialChars}`; the device keeps the partial text and the outbox sends a continuation later |
| `stop_reason: refusal` | Sonnet 5.5: server-side `fallbacks:'default'`. Haiku 5.5 (no server fallback [V-skill]): emit `replace`, escalate the session to Sonnet; still refused → graceful in-character decline + safety router |
| `stop_reason: max_tokens` | One continuation turn (C2) |

- A per-upstream breaker skips a failing upstream for 30 s, which prevents thundering retries during an incident.
- Client disconnect aborts the upstream. Whether Anthropic bills only the tokens generated before the abort is UNVERIFIED; we assume yes.

### 5.6 Prompt caching when context is assembled on the device

Order: tools (fixed, sorted), then `system` = relay persona prefix (**breakpoint 1, 1 h**, shared by the fleet), then the first user message = per-user stable block (Field Notes snapshot, Temperament, House Rules; rendered with sorted keys and stable IDs; **breakpoint 2, 5 m**), then prior turns replayed byte-identically from the local DB, then the new turn (user text + tagged working-set memory + avoid list; automatic 5 m breakpoint). Volatile values such as the local time go after the last breakpoint.

- The minimum cacheable prefix on Haiku 5.5 and Sonnet 5.5 is 512 tokens [V-skill].
- Changing effort or thinking mid-session invalidates the cache, so both stay fixed per route and session.
- Tests (W3):
  - Rendering the same history twice must give byte-identical JSON.
  - `cache_read_input_tokens > 0` on turn 2 against dev.
  - Alert if the hit rate drops by more than 20%.

### 5.7 CPU, capacity, privacy

- **CPU:** measured in V8 [relay-scale §2]:
  - Normalizing a 400-token turn costs 0.26 ms warm and about 1 ms cold. HMAC costs 0.002 ms and ECDSA 0.08 ms.
  - A typical turn is about 1.5–3 ms, inside the 10 ms Free limit [V].
  - Deltas are coalesced into frames of ≥32 B or ≥30 ms.
  - Chat `maxOut` is 2048, with a continuation on `length`.
  - Alert when CPU p99 exceeds 6 ms.
- **Capacity on Free:**
  - The binding limit is 100k Worker requests/day [V], which supports about 12.5k DAU at 5 turns/day, about 7.7k at 10 and about 4.3k at 20.
  - DO limits (100k requests and 100k rows written per day [V]) bind slightly later.
  - The free quota resets at 00:00 UTC, which lands in the US evening peak, and overruns fail hard (error 1027). The relay is set to fail closed, and the app treats that as `unavailable`: offline features plus the letter-later outbox.
- **Privacy:**
  - At rest the relay holds only InstallDO (pubKey, counters, buckets, tier, timestamps), SpendDO (daily totals), TallyDO (state counts) and ReportDO (user-submitted reports).
  - Logs carry only route, model, status, ttfbMs, cpuMs, token counts, cost, breaker level and a hashed iid prefix, sampled at 10%.
  - Disable invocation logs if they capture headers (UNVERIFIED). The privacy canary runs against Workers Logs.
  - The InstallDO self-deletes via an alarm after 90 days of inactivity.

### 5.8 Is load balancing needed? No.

- **Client → relay:** Cloudflare anycast routes each request to a nearby location, and Workers create isolates on demand ("no general limit on requests per second" [V]). There are no servers to balance.
- **Relay → Anthropic:** a single global endpoint that balances its own load. Splitting traffic across workspaces would halve cache hits, so it is not done.
- **State:** one DO per install (about 1,000 rps soft limit per object, unlimited objects [V]). SpendDO gets about one flush per isolate-minute, so there is no hot single point.
- **The only "balancing" we own:**
  1. The model fallback chain.
  2. Weighted, health-checked selection among the founder's self-hosted GPU replicas inside the relay (breaker: open after 3 consecutive failures, half-open after 30 s), reached through a free Cloudflare Tunnel with a relay-only bearer secret.

  Cloudflare's paid Load Balancing product is not needed.

---

## 6. (e) On-device data model, encryption and keys

### 6.1 Driver and ports

- **Default:** `expo-sqlite` 58.0.18 with `useSQLCipher: true` and `enableFTS: true`, plus Drizzle 0.45.x (pinned stable), all behind a `SqlDriver` port [V package inspection, local-storage §1].
- **Swap adapter:** `op-sqlite` 19.0.7. It has SQLCipher 4.19 and sqlite-vec, but clashes with `expo-updates` on iOS unless `useThirdPartySQLitePod` is set.
- **Ports** (all return `Result<T, StorageError>`):
  - `SqlDriver`, `KeyVault`, `VectorIndex` (`JsQuantizedIndex` default, `SqliteVecIndex`, `NativeKernelIndex`), `FullTextIndex` (FTS5).
  - `Embedder` (`ExecuTorchMiniLM` default, `RelayEmbedder`), `MemoryRepository`, `ConsentRepository`, `AuditLog`, `LiveQuery`, `Clock`, `IdGen`.
- **Lint:** only `packages/storage` and `apps/mobile/src/platform/{sqlite,secure-store}` may import `expo-sqlite`, `op-sqlite` or `expo-secure-store`.
- **Silent-plaintext guard:** after `PRAGMA key`, `PRAGMA cipher_version` must return a value; otherwise fail with `CipherUnavailable`, which is fatal and never writes plaintext [V: in expo-sqlite `PRAGMA key` is a no-op without SQLCipher].
- **Do not ship expo-sqlite's bundled sqlite-vec:**
  - there is no iOS framework (expo/expo#43455);
  - the Android `.so` is 4 KB-aligned (expo/expo#51329);
  - Google Play blocks updates without 16 KB support from 1 Feb 2027 [V].
  - CI gate: unpack the AAB and fail if any `.so` has LOAD alignment below 0x4000.
- **OpenSSL on Android** (expo-sqlite links 3.3.2, which is out of support, expo/expo#51975) is a low-exposure risk the founder must accept in ADR-0009.

### 6.2 Keys

| Key | Generation | Storage | Purpose | Destroyed by |
|---|---|---|---|---|
| **DEK** (256-bit) | `expo-crypto.getRandomBytes(32)` | SecureStore `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, **no** `requireAuthentication` | SQLCipher raw key `PRAGMA key = "x'…'"` (skips PBKDF2) | Erase everything; `PRAGMA rekey` for rotation (`meta.key_version`) |
| **Tombstone key K_t** | random 32 B | SecureStore (device only) + inside backups (wrapped) | `key_hmac = HMAC(K_t, canonical(spo))` | Erase everything |
| **Backup key BK** | random 32 B | iOS: iCloud Keychain (`kSecAttrSynchronizable`, E2E encrypted [V]); Android: Block Store (`shouldBackupToCloud` only if E2E available); also wrapped by the Spare Key | Wraps per-snapshot content keys | Erase everything → every leftover snapshot becomes unreadable |
| **Snapshot content key** | fresh per snapshot | wrapped by BK in the `.sgk` header | AES-256-GCM, 1 MiB chunks, nonce bound to chunk index + last-chunk flag | n/a |
| **Spare Key** | 128-bit shown as 7×4 base32 groups + check, QR card | Only with the user (printed) | Wraps BK for cross-platform restore | User |
| **household_id** | UUIDv4 | With BK escrow + inside backups | RevenueCat app user ID; never logged | Erase everything |

- **Why `AFTER_FIRST_UNLOCK`:** background tasks (letter drafting, the planner, retention) must open the DB while the phone is locked. `THIS_DEVICE_ONLY` keeps the DEK out of iCloud Keychain and device backups [V].
- **Biometrics are an optional app-lock screen** (`expo-local-authentication`), never a binding on the DEK. Keys bound to biometrics are invalidated when the user adds a fingerprint [V], which would lose the data permanently.
- **iOS reinstall:** Keychain items survive uninstall [V]. If the DEK exists but the DB doesn't, treat it as a reinstall and replace the key. If the DB exists but the key is missing, show "Restore from backup / Start fresh", and never auto-delete.
- **iOS file protection:** class C (the default) plus SQLCipher. Class A would break background work and risk torn writes. The DB file is set `isExcludedFromBackup` (Apple 5.1.3(ii)).
- **The widget never touches the DB.** It reads a tiny snapshot in the App Group: pose, ring count, weekday, a note-waiting flag, and no health text.
- **Android:**
  - `allowBackup=true` with include-only `dataExtractionRules` covering `files/backup/latest.sgk` in both cloud-backup and device-transfer.
  - SecureStore prefs are excluded explicitly; `disableIfNoEncryptionCapabilities=true`.
  - Delivered by a small O-owned config plugin.

### 6.3 Schema (summary; full DDL in `06-raw-local-storage.md` §5.1, owned by W2 via O manifest)

**Conventions:**
- `INTEGER PRIMARY KEY` plus a `uid` ULID for export, backup and future sync.
- Instants are stored as epoch-ms UTC. Local days are `local_date` + `tz`.
- Enums are `TEXT` with a `CHECK`. JSON is validated by zod on write and carries `schema_ver`. Tables are `STRICT`.
- **Sync-ready at no extra cost:** a per-row `rev` and `updated_at`, deletions kept as tombstones, and a change counter per table in `meta`.

| Group | Tables | Hot index |
|---|---|---|
| Infra | `meta`, `outbox(client_msg_id UNIQUE, lane, next_attempt_at)`, `job(kind, cursor, next_run_at)` | `outbox(lane, id)` |
| Ledger (authoritative; Hollis reads, never recalls) | `regimen`, `dose_log`, `checkin`, `side_effect`, `supply_item`, `appointment` | `dose_log(regimen_id, taken_at DESC)`, `(local_date)` |
| People | `entity`, `entity_alias` (+ `fts_entity` trigram) | PK `(alias_norm, entity_id)` |
| Field Notes (bitemporal SPO) | `field_note` (valid time `valid_from/valid_to`; transaction time `recorded_at/superseded_at`; `ink`, `pressed`, `user_locked`, `status`, `lineage_uid`, `sensitivity`, source receipt) + `fts_note` | partial `fn_current`, unique `fn_one_current`, `fn_pressed` |
| Transcript | `session`, `message` (`expires_at` = 90 days; off-record turns never inserted), `message_part_opaque` (reasoning blocks, local only), `episode` + `fts_episode` | `message(expires_at)` |
| Threads | `open_thread` | partial `ot_open` |
| Anti-repetition | `utterance` (ring 500; `norm_hash`, `simhash`, MinHash bands) | ring by id |
| Embeddings | `embedding(owner_type, owner_id, model_id, dim, scale, vec_i8, bits)` (keyed by model, so swaps re-embed in the background with dual reads) | PK |
| Forgetting | `tombstone(key_hmac, sketch 48 B optional, scope, reason)`; **no text, no full vector** | `tomb_key` |
| Privacy | `consent_event` (append-only), `audit_log` (hash-chained; Forget nulls the payload and keeps the hash, so the chain still verifies) | `consent_latest(kind, at DESC)` |
| Receipts | `turn_context(assistant_msg_uid, note_ids, episode_ids, thread_ids, persona_version, provider, model_id, route)` | PK |
| Proactive | `notif_plan(stable_id, fire_at, kind, priority, trigger_ref)`, `note_draft(trigger_ref, text, drafted_at, validated_at)` | `fire_at` |
| Extension | `domain_event(type, occurred_at, local_date, payload_json, schema_ver)` append-only; `ext_state(ns, key, value_json)` | `(type, occurred_at)` |

FTS5 tables use `secure-delete=1` [V SQLite FTS5 docs] and `bm25` ranking. `PRAGMA secure_delete=ON` is set database-wide.

### 6.4 Operations as single transactions

| Action | Effect |
|---|---|
| Learn | INSERT version (`pencil`), after an O(log T) tombstone HMAC check (+ optional sketch Hamming) and a `user_locked` check |
| World changed | Supersede old version, close valid time, insert new |
| Amend | New transaction-time version, `ink`, `user_locked` |
| Ink | In-place status change + audit |
| Press | Pinned, always injected |
| Strike | All versions → `struck` + tombstone |
| Forget | Hard-delete all versions + FTS rows (trigger) + embeddings (vector slot swap-remove, zeroed) + audit payload null + tombstone + re-summarize affected episodes (job) + `wal_checkpoint(TRUNCATE)` + Bloom/LSH rebuild + immediate new backup snapshot |
| Topic wipe | Same as Forget over an FTS + vector + entity candidate set **confirmed by the user** |

### 6.5 Migrations and backups

- **Migrations:**
  - Forward-only and additive when shipped by OTA, because an OTA can roll back to the embedded bundle. Destructive steps ship one store release later.
  - Snapshot before migrating; one transaction per migration.
  - CI tests each migration against fixture DBs from every shipped schema version, in Node.
  - FTS5 tables use custom Drizzle migrations.
  - Backfills (re-embed, FTS rebuild) are resumable jobs, not migrations.
- **Backup (`packages/backup-core`, pure TS, testable in Node with real crypto):**
  - A logical export is compressed, then encrypted chunk by chunk. The header reveals nothing beyond file size.
  - Sections the app doesn't recognise (for example the future gamification namespace) are kept and written back unchanged.
  - AES-GCM + HKDF are WebCrypto-compatible, so users can decrypt their own data with an offline web tool.
  - **Restore:** into a fresh DB in one transaction, then an atomic swap. Embeddings are rebuilt in the background if the model differs; full-text search serves until then.
  - **Single active device:** a second phone restoring the same household makes the older one show "Hollis has moved" instead of silently merging.
  - **Ports:** `BackupTarget` adapters (`keepsake-file`, `android-autobackup`, `local-mirror`; later `icloud-drive` behind a flag, `gdrive-appdata` in v1.1) and `KeyEscrow` adapters (`icloud-keychain`, `block-store`, `none`). iCloud Keychain sync and Block Store need one small local Expo module (W2).
  - **Crypto library:** `react-native-quick-crypto` 1.1.10 (Argon2id for the v1.1 passphrase, HKDF, AES-GCM). RN 0.88 needs nitro-modules ≥0.36 [V research].

### 6.6 Extension points for the gamification spec (not designed here)

- Features project their state from the ledger plus `domain_event`. They never mutate ledger rows.
- There are no decay columns and no "last fed" penalties anywhere.
- A feature's own tables live in a namespaced migration set (`keeping_*`), or in `ext_state` for small state. The backup format round-trips unknown sections.
- The character state machine (§9 Skia rig) has an extension slot for brumation states.
- **Note for O:** `07-gamification-keeping.md` still assumes Supabase tables with RLS, an edge scheduler and Rive bindings. Those translate one to one into local `keeping_*` tables, `planProactive` inputs and Skia rig parameters. O reconciles this when landing its contracts.

---

## 7. Engineering standards (requirement 6, summary; detail in `06-raw-eng-standards.md`, `06-raw-spec-dsa.md`)

- **Specs:**
  - `specs/constitution.md` holds C1–C9.
  - Each feature gets `specs/NNN-slug/{spec.md, design.md, tasks.md}` with EARS requirements under stable IDs (`SG-MEM-001`), numbered correctness properties (each with at least one fast-check test), an error table, a privacy class per field, a complexity budget and acceptance tests by test name.
  - `spec-lint` checks the EARS form and unique IDs. `spec-trace.ts` fails CI when a requirement has no test, a property has no `test.prop`, or a budget has no bench.
  - ADRs use MADR 4.0 with a "Confirmation" section that names the CI check.
- **Result and errors:**
  - A hand-rolled `packages/core/src/result.ts` of about 80 lines: `ok/err/map/mapErr/andThen/all/fromPromise/fromThrowable`, early-return style.
  - One `AppError` union with groups `domain | validation | infra | provider | safety | cancelled`, each with a closed list of codes. `StorageError`, `KeyVaultError` and `ModelError` slot into `infra` and `provider`.
  - Bugs are a thrown `Defect` and are never returned as values.
  - `isRetryable` and `userMessageKey` are each one exhaustive switch, checked with `assertNever` and `switch-exhaustiveness-check`.
- **Boundaries:**
  - try/catch, `JSON.parse` and enums are banned outside adapters, platform, composition, route layouts and Worker entry points (`no-restricted-syntax`).
  - `eslint-plugin-functional` bans `throw` and mutation in `core`, `contracts` and `companion-brain`.
  - zod 4 (jitless) runs at every trust boundary: SSE frames, Worker bodies, model output, tool args, backup import, config, route params. `parseAt()` returns field paths, never values.
- **React error boundaries:**
  - Every route group exports an `ErrorBoundary`.
  - `react-error-boundary` wraps the Skia character (fallback: a static PNG), each message, charts and cards.
  - **The crisis card entry point sits outside every boundary.** A Maestro test forces a crash and checks the card is still visible.
  - Sentry is wired into the boundaries explicitly.
- **Logging:**
  - A `Logger` port with a typed event catalog. Attributes may only be numbers, booleans, branded IDs or enum literals, so text is impossible to log.
  - Sinks: dev console; a 256-entry ring buffer for a "Share diagnostics" export the user can read first; Sentry breadcrumbs only after opt-in, with `sendDefaultPii:false`, no replay, no screenshots, and fetch breadcrumbs reduced to method, status and a templated path.
- **Modularity:** three layers of enforcement.
  1. Package `exports` maps block deep imports.
  2. `eslint-plugin-boundaries` v7 in the app: routes → `features/*/index.ts` → `shared/`; `platform/*` is reachable only from `composition/`.
  3. `dependency-cruiser` in CI: `no-circular`, mobile may not import the brain or persona, `core` stays pure, `no-sdk-outside-adapters`.

  Other limits: `max-lines` 300, functions of 60 lines (80 in `.tsx`), complexity 10.
- **Dependency injection:**
  - `createContainer(cfg, platform)` builds frozen plain factories, exposed to React through one Context and `useDeps()`. Tests use `createTestContainer(overrides)`.
  - The relay uses `handler(req, env, deps)`. No DI framework.
- **State:**
  - SQLite behind repositories is the source of truth. Live reads go through the `LiveQuery` port with `useSyncExternalStore`.
  - Zustand holds ephemeral UI state per feature.
  - TanStack Query is used only for network calls.
  - MMKV is dropped: small prefs go in SQLite `meta`/`ext_state`, which removes a native dependency.
- **TypeScript:** 6.x (TS 7 lacks the compiler API typescript-eslint needs) with `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`, `erasableSyntaxOnly` and `moduleResolution: bundler`.

---

## 8. Hot paths: data structures, complexity, budgets (p95 on RefDevice-A; all UNVERIFIED until benched)

| Hot path | Structure / algorithm | Time | Space | Budget |
|---|---|---|---|---|
| Crisis L0 screen | Aho–Corasick automaton in typed arrays, two normalized views, deliberately over-triggers | O(n + z) | ~1.1 MB | ≤2 ms / 8k chars |
| Query embedding | MiniLM-L6 (ExecuTorch, XNNPACK), 384-d | O(tokens) | ~23–46 MB model | 7 ms (iPhone 17 Pro), 21 ms (OnePlus 12) [V RNE benchmarks] |
| Vector search | `Int8Array` vectors + 1-bit sign prefilter (XOR + popcount), bounded max-heap k′=80, exact int8 rescore; swap-remove delete | O(N·d/32 + N log k′ + k′·d) | ~437 B/vector (4.4 MB @10k) | ≤25 ms @10k (spike S-1); native adapter if it fails |
| Full-text search | FTS5 bm25, LIMIT 50 | ~O(Σ posting lists + k log k) | index | ≤5 ms |
| Fusion | RRF (k=60) + recency + importance + pin/thread boosts over a `Map` of ≤150 candidates | O(m log k) | O(m) | <1 ms |
| Context packing | Required items first, then greedy by value/token with the ½-of-best guarantee; calibrated chars/token per profile | O(n log n), n ≤200 | O(n) | ≤3 ms |
| Anti-repetition | Avoid list from ring buffer O(1); MinHash k=64 + LSH 16×4; Bloom (~240 KB) for verbatim 8-grams; SimHash Hamming ≤3 | ≤O(500) per check | 256 B/utterance | ≤10 ms |
| Patterns | Window functions by `cycle_day` over the last 8 cycles; median/MAD; precomputed significance table | ~700 ops | O(rows) | ≤5 ms |
| Notification planner | `planProactive`: candidates → priority sort → take ≤48; backoff projected as if all notes are ignored; `reconcile` diff by stable ID | O(n log n) + O(n + m) | O(n) | ≤20 ms, usually 0–3 native calls |
| Outbox | Append-only, UUIDv7 keys, per-lane FIFO, delete on ack | O(log N) per op | O(N) | ≤2 ms |
| Consent lookup | `consent_latest` index; in-memory cache | O(log n) / O(1) | O(kinds) | µs |
| AI-disclosure timer | Last-shown timestamp, injected clock | O(1) | O(1) | µs |
| Streaming render | Chunk array flushed once per frame (or 50 ms); only the tail paragraph re-renders; announce once on done | O(tail) per flush | O(text) | ≤4 ms/flush |
| Message list | `Map` + ordered ID array, keyset pagination | O(log n + k) | O(k) | 60 fps |
| Skia rig per frame | Pose blend O(B·K), FK in topological order O(B), linear-blend skinning O(V·2) in preallocated `Float32Array`s, 1 atlas draw per z-band | ~600 MACs | fixed | <0.5 ms (UNVERIFIED) |
| Backup build | Streaming read → compress → 1 MiB AES-GCM chunks | O(rows) | ~1 MiB peak | background |
| Relay admission | HMAC verify + 1 DO `reserve` (bucket O(1), receipt ring K=8) | O(1) | O(1)/install | ≤1 ms CPU |
| Relay stream normalize | Incremental SSE parse, tool-arg fragment array + single parse, frame coalescing | O(bytes) | O(1) carry, O(A) args | ~0.3–1 ms / 400 tokens |
| Spend breaker | Isolate accumulator + per-day DO flush; ring of 60 one-minute buckets for rolling-hour rate | O(1) | O(60) | 0 extra requests/turn |
| Retry backoff | Full jitter closed form | O(1) | O(1) | — |
| Bitemporal queries | B-tree + partial indexes (`fn_current`); R*Tree only beyond ~50k versions | O(log N + r) | index | ≤5 ms |

**Testing per hot path:**
- Each fast algorithm is checked against an obviously correct slow oracle with fast-check.
- The outbox, notebook, planner and rate limiter get model-based tests (`fc.commands` + `fc.modelRun`).
- Reassure tracks relative render regressions.
- A dev-only bench screen on RefDevice-A produces the absolute numbers.
- fast-check and Reassure move from "post-launch" into v1.

---

## 9. (f) Free-first stack and every remaining cost

| Concern | Choice | Free-tier limit that matters [V unless noted] | Cost |
|---|---|---|---|
| App | Expo SDK 58 / RN 0.88 | — | $0 |
| Character | **Blender-authored 2D cutout rig → `hollis.rig.json` + atlas, played by react-native-skia + Reanimated** (scutes via SkSL palette shader) | — | $0 (Rive free exports show a splash; Cadet $108/yr [V3]) |
| Builds | Expo Build Free (15 iOS + 15 Android/mo, low-priority queue) + local Android (Gradle on Windows / WSL) + Codemagic personal (500 macOS min/mo) overflow | stops at quota until the 1st | $0 |
| Submit | Expo Submit | included | $0 |
| OTA | Self-hosted Expo Updates protocol on Worker + R2 (code-signed); EAS Update Free for the tester channel only | EAS Free: 1,000 MAU, no overage; R2 10 GB, free egress | $0 (Worker fit UNVERIFIED; fallback Codemagic Patch, free ≤100k MAU [V3]) |
| CI | GitHub Actions Free ($12 included compute: ubuntu-slim ≈6,000 min, Linux ≈2,000 min, macOS ≈190 min) + self-hosted Windows runner (free) + Codemagic for iOS E2E | rulesets/branch protection/Pages/CodeQL need Pro on private repos | $0 |
| Merge policy without Pro | Claude Code hook blocks push to `main`/force-push/merge until checks pass (`pnpm ship`); lefthook pre-push; post-push audit workflow opens an issue + revert PR | — | $0 |
| E2E | Maestro CLI locally; Android in Actions with KVM; iOS on Codemagic (spike) | Maestro Cloud $250/device/mo | $0 |
| Relay | Cloudflare Workers Free + SQLite Durable Objects | 100k req/day, 10 ms CPU/req, DO 100k req + 100k rows written/day, KV 1k writes/day (never counters) | $0 to ~4k–12k DAU |
| Legal site, config, kill switches | Static assets on the Worker | static requests free | $0 |
| Server DB | none (local-first); DO SQLite for relay state | — | $0 |
| Crash reports | Sentry Developer, opt-in, scrubbed | 1 user, 5k errors, 30-day lookback | $0 |
| Analytics | None in v1 (PostHog Free opt-in later if needed) | 1M events | $0 |
| Purchases | RevenueCat behind an `EntitlementsPort` | free < $2.5k MTR | $0, then 1% MTR |
| Abuse | App Attest + Play Integrity + DO buckets | Integrity 10k req/day default | $0 |
| Notifications | Local only (`expo-notifications`, `expo-background-task`) | — | $0 |
| Widget | `expo-widgets` | — | $0 |
| Backup | User-owned (Android Auto Backup E2E; Keepsake file) | 25 MB per app on Android | $0 |
| On-device AI | ExecuTorch MiniLM (bundled); Apple FM / Gemini Nano (flagged) | device/quota limited | $0 |
| Security scanning | gitleaks, semgrep CE, osv-scanner, zizmor, actionlint, Dependabot | — | $0 |
| Sound | Phone recordings + CC0 foley | — | $0 (ElevenLabs dropped) |
| Fonts | Instrument Serif / Newsreader / Instrument Sans | free licences | $0 |

**Every remaining cost:**

| Type | Item | Cost | Trigger |
|---|---|---|---|
| Unavoidable | Apple Developer Program | $99/yr | now |
| Unavoidable | Google Play registration | $25 once | now |
| Unavoidable | LLM/VLM API usage (Anthropic default) | Haiku 5.5 $0.10 in / $0.01 cache read / $0.50 out per MTok (prompts ≤100K; $0.50/$2.50 beyond); Sonnet 5.5 $2 / $0.10 / $10 [V-skill]. ≈ $0.23 / $0.51 / $1.82 per light/typical/heavy user-month on Haiku default; $0.55 / $2.16 / $7.90 if Sonnet is the default [relay-scale §8] | usage |
| Conditional (needs founder approval) | Cloudflare Workers Paid | $5/mo + $0.30/M requests above 10M (~$5.35/mo at 10k DAU) | 60% of any daily Free limit on 3 consecutive days, relay CPU p99 >6 ms, or public launch (recommended because Free fails hard at 00:00 UTC) |
| Conditional | RevenueCat | 1% of MTR | months ≥ $2.5k MTR |
| Conditional | R2 above 10 GB | ~$0.015/GB-mo (UNVERIFIED rate) | unlikely |
| Free but scheduled | Play Integrity quota increase; Apple PCC entitlement; Small Business Program | $0 | apply now |
| Optional | Custom domain | ~$10–11/yr (UNVERIFIED) | for professional legal URLs + free email routing |
| Optional | Low-end Android test phone | one-off hardware | performance spikes |
| Optional | fal.ai style frames | ~$10–20 once | can be skipped |

**Explicitly avoided:** GitHub Pro, Rive Cadet, Expo Starter/Production, Maestro Cloud, Sentry Team, Supabase Pro, ElevenLabs, PostHog paid, Cloudflare Load Balancing, OpenRouter in production (5.5% fee and an extra processor).

**Schedule costs:** Google Play personal accounts need a closed test with 12 testers for 14 days, so start at least 3 weeks before launch. Enrolling as an organization (free D-U-N-S number) removes this and also satisfies Apple 5.1.1(ix) for health apps; founder decision. The EAS low-priority queue adds waits as well.

---

## 10. (g) What the Supabase/Postgres parts of the old plan become

| Old (PLAN / 03) | New | Owner |
|---|---|---|
| Supabase dev + prod projects, Pro plan, PITR | **Removed.** No server DB. Data durability = user-owned backups (§6.5) | — |
| Anonymous auth → Sign in with Apple/Google; Apple code exchange + token revoke (`internal.apple_tokens`) | **Removed.** Identity = attested install (`InstallDO`) + `household_id` for purchases | W5 |
| `profiles`, `companions`, `sessions`, `messages`, `turn_context`, `episodes`, `memory_facts`, `memory_audit`, `open_loops`, `utterance_ledger`, `working_set` | Local SQLite: `meta`/settings, `session`, `message`, `turn_context`, `episode`, `field_note`, `audit_log`, `open_thread`, `utterance`; working set = in-memory prefetch result | W2 |
| GLP-1 domain tables (`meds`, `dose_logs`, `weight_logs`, `symptom_logs`, `checkins`) | Local `regimen`, `dose_log`, `checkin`, `side_effect`, `supply_item`, `appointment` (weight stays out of rituals/rings by design) | W2 |
| `consents` table | Local append-only `consent_event` ledger | W6 (logic) / W4 (UI) |
| `internal.memory_tombstones` (embedding + hash) | Local `tombstone` (keyed HMAC + optional 48 B sign sketch; no text, no full vector) | W2 |
| pgvector exact search + tsvector; gte-small in edge | JS int8 + bit index (or sqlite-vec / native adapter) + FTS5; MiniLM-L6 on device | W2 |
| pgmq extraction worker, pg_cron, nightly batch | Device `job` table + runner (post-turn, idle, background task, before next session) | W2 (runner) / W3 (prompts) |
| `functions/chat` + `_shared/llm` | `relay/` Worker: `/v1/turn`, adapters, persona, retry/fallback | W3 |
| `functions/api` (Hono): bootstrap, memory, session, export, account | `/v1/config` (static, signed), `/v1/refresh`; memory/session/export are local; account routes removed | O / W5 |
| `functions/worker` | Device job runner | W2 |
| `functions/scheduler` + push tokens + Expo push + receipts sweep (`push_tokens`) | Device `planProactive` + `reconcile` + local notifications + `expo-background-task`; Worker crons (≤5) only for DO housekeeping | W5 |
| `functions/webhooks` (RevenueCat) + `entitlements`, `internal.webhook_events` | RevenueCat is the source of truth; relay lookup on refresh, cached in InstallDO (optional `/v1/rc-webhook` later) | W5 |
| `functions/health` | `/v1/health` | O |
| `internal.llm_usage`, `usage_daily`, cost alerts | Content-free Worker logs + `SpendDO` daily totals + breaker; Console spend alerts | W5 |
| `internal.persona_cards`, `internal.model_routes` | `relay/src/persona/<version>/` (versioned files) + `relay/config/{models,routes}.ts` (+ KV override for enable/disable/reorder only) | W3 / O |
| `internal.safety_events` | Local audit rows + anonymous `TallyDO` daily counts | W3 / W5 |
| `crisis_resources` | Bundled JSON in the app (OTA-updatable) | W4 |
| `reports` | `ReportDO` (90-day purge, receipt code) | W5 |
| Supabase Storage | None (images are processed transiently, never stored server-side; Files API not used) | — |
| RLS on every table, pgTAP, squawk, splinter, RLS meta-test, deletion-cascade meta-test, type-drift check | Device is single-tenant, so no RLS. Replaced by: SQLite schema tests and migration-fixture tests in Node (better-sqlite3), a **forget-coverage test** (every table holding user content is reached by Forget/Erase; canary scan of the DB file, WAL and FTS shadow tables), DO unit tests (`@cloudflare/vitest-pool-workers`, package name UNVERIFIED), and `wrangler deploy --dry-run` | W2 / W5 / W6 |
| `verify_jwt` config assertions; `supabase/config.toml`; `_shared/core` | `relay/wrangler.jsonc`; `relay/src/core/**` (HTTP, SSE encoder, env with `LLM_MODE` prod guard, logger, errors); a test asserting which routes are unauthenticated | O |
| `/account/delete`, `/export`, web deletion page with magic link | Local Erase everything + `/v1/forget-device`; local export; web page explains on-device deletion and the report-deletion receipt (no account to delete; Apple 5.1.1(v) and Google's account-deletion rule apply only to apps with accounts, UNVERIFIED for counsel) | W4 / W6 |
| Supabase MCP rule in CLAUDE.md; Supabase plugin | Removed (plugin may be disabled); secrets rule gains `wrangler secret put` | O |

**Is Supabase justified anywhere? No.**
- Local-first plus no accounts removes every Postgres use.
- The Free plan pauses after a week of inactivity, has no backups and allows two projects.
- Edge Functions have a 150 s request cap, and streamed bytes count toward the 5 GB of egress [V].
- Its only advantage is 2 s of CPU per request, which the relay doesn't need.

---

## 11. (h) Monorepo, workstreams, frozen interfaces, merge order, M0 brief

### 11.1 Revised layout

```
apps/
  mobile/                         Expo SDK 58 app
    app/                          expo-router routes (thin)
    src/features/<name>/          chat, notebook, rituals, errands, onboarding, privacy, settings,
                                  customization, paywall, proactive, safety, home  (index.ts = public API)
    src/shared/{ui,lib}/
    src/platform/<capability>/    sqlite, secure-store, key-escrow, embedder, models/{relay,ai-sdk-bridge},
                                  notifications, background-task, widgets, attest, purchases, telemetry, backup-targets
    src/composition/              composition root (O)
    src/config/device-models.ts
    plugins/                      config plugins: backup rules, iOS exclude-from-backup, 16 KB checks (O)
  web/                            static legal site → deployed as Worker static assets
relay/                            Cloudflare Worker (stateless LLM relay)
  wrangler.jsonc  src/index.ts  src/core/**                         (O)
  src/routes/{turn,classify,embed}.ts  src/adapters/llm/{anthropic,openai-compat,fixture}/  src/persona/  src/retry/  (W3)
  src/admission/{attest,token,bucket,breaker}/  src/do/{install,spend,report,tally}.ts  src/routes/{challenge,register,refresh,report,tally,forget-device}.ts  (W5)
  config/{models,routes}.ts                                         (O; edits gated by eval lock)
ota/                              self-hosted Expo Updates Worker + R2 (W6)
packages/
  contracts/        zod: SSE union, RelayTurnRequest, ModelEvent mirror, DTOs, backup header, consent, DataRecipient, config  (O)
  core/             result.ts, errors.ts, ports/** (O); llm/ router, executor, breaker, backoff, conformance kit (W3);
                    proactive/ planner + reconcile (W5); testing/ (O)
  companion-brain/  PromptPlanner, PromptProfiles, ToolLoop, SafetyRouter + L0 lexicon, avoid-list, errand policy (W3)
  memory/           MemoryRepository, retrieval (FTS+vector+RRF), JsQuantizedIndex, tombstones, extraction schema, patterns (W2)
  storage/          SqlDriver adapters, KeyVault, Drizzle schema, migrations (custom FTS5) (W2)
  backup-core/      .sgk format, envelope crypto, snapshot/restore state machine (W2)
  privacy/          consent ledger logic, ConsentToken mint, disclosure timer, policy/label generators (W6)
  design-system/    tokens, primitives (W1)
  character/        Skia cutout-rig runtime, state machine, CharacterView (W1)
evals/              promptfoo suites, gate.ts, goldens (W6); eval-lock.json (O, written by gate PRs)
specs/              constitution.md (O); NNN-slug/ per feature (owning stream)
privacy/inventory.yaml (W6)
tools/rig-export/   Blender export_rig.py, atlas packer (W1)
assets-src/         Blender sources, art (W1)
scripts/            store-check.ts, so-align-check.ts (W6); sync-anthropic-caps.ts (W3); spec-lint/spec-trace (O)
.maestro/  .github/workflows/  docs/{adr,runbooks,release,design}
```

### 11.2 Workstreams (exclusive path ownership)

| Stream | Goal | Owns (exclusive) |
|---|---|---|
| **W1 — Design system, character, assets** | Premium visual language; Skia cutout rig + Rig Lab; customization UI | `packages/design-system/**`, `packages/character/**`, `tools/rig-export/**`, `assets-src/**`, `apps/mobile/assets/{fonts,rig,sounds,images}/**`, `apps/mobile/app/(dev)/**`, `apps/mobile/app/(customize)/**`, `apps/mobile/src/features/customization/**`, i18n `{design,customize}.json`, `design/**`, `docs/design/**`, `specs/*-character*`, `specs/*-design*` |
| **W2 — Local data platform and memory** | Encrypted DB, keys, schema, migrations, retrieval, memory lifecycle, patterns, backup core + targets | `packages/{storage,memory,backup-core}/**`, `apps/mobile/src/platform/{sqlite,secure-store,key-escrow,embedder,backup-targets}/**`, the local Expo module for Keychain-sync/Block Store (`apps/mobile/modules/key-escrow/**`), `apps/mobile/src/features/notebook/data/**` (repos only), `specs/*-memory*`, `specs/*-storage*`, `specs/*-backup*` |
| **W3 — AI brain and relay generation path** | Model port adapters, router/executor, persona, prompt profiles, safety router, errand policy, relay `/turn`, `/classify`, `/embed` | `packages/companion-brain/**`, `packages/core/src/llm/**`, `relay/src/{routes/turn.ts,routes/classify.ts,routes/embed.ts,adapters/**,persona/**,retry/**}`, `apps/mobile/src/platform/models/**`, `scripts/sync-anthropic-caps.ts`, `docs/adr/01xx-brain-*`, `specs/*-brain*`, `specs/*-model*` |
| **W4 — Mobile app core** | Onboarding (Door, age, consent flows, Sitting), chat UI with outbox, notebook UI, rituals (Ring, shot log, check-ins, Week Dial), errands UI, report, crisis card, AI disclosure UI, Brass Drawer, Erase/Export UI, Bench/home | `apps/mobile/app/_layout.tsx`, `app/(onboarding)/**`, `(home)/**`, `(chat)/**`, `(notebook)/**`, `(rituals)/**`, `(errands)/**`, `(settings)/**`, force-update screen; `apps/mobile/src/features/{onboarding,home,chat,notebook(ui,model),rituals,errands,safety,privacy,settings}/**`; i18n for those namespaces; crisis resources JSON |
| **W5 — Money, limits, proactive** | RevenueCat + paywall + meter; attestation client; relay admission (tokens, buckets, breaker, DOs), report/tally/forget routes; proactive planner, notifications, background task, widget | `relay/src/{admission/**,do/**,routes/{challenge,register,refresh,report,tally,forget-device}.ts}`, `packages/core/src/proactive/**`, `apps/mobile/app/(paywall)/**`, `apps/mobile/src/features/{paywall,proactive}/**`, `apps/mobile/src/platform/{attest,purchases,notifications,background-task,widgets}/**`, i18n `{paywall,notifications}.json`, `specs/*-limits*`, `specs/*-proactive*`, `specs/*-billing*` |
| **W6 — Quality, privacy compliance, release** | Evals + gate, conformance runs, Maestro, CI jobs (non-frozen), store-check, privacy inventory and generated labels, consent ledger + policy generator, legal site, OTA server, runbooks | `evals/**` (except `eval-lock.json`), `.maestro/**`, `apps/mobile/__perf__/**`, `.github/workflows/{e2e,nightly,release,security-nightly,post-push-audit}.yml`, `codemagic.yaml`, `.semgrep/**`, `.gitleaks.toml`, `scripts/{store-check,so-align-check}.ts`, `packages/privacy/**`, `privacy/**`, `apps/web/**`, `ota/**`, `apps/mobile/store.config.json`, `docs/{release,runbooks}/**`, `specs/*-privacy*`, `specs/*-quality*` |

**Ground rules (unchanged from 03 §2):**
- One worktree, one branch (`ws/<id>-<slice>`) and one session per stream.
- Small slice PRs, CI green.
- Cross-stream code is imported only after it merges.
- New dependencies, contract changes and frozen-file edits go to O as proposed diffs.
- Human review is required for: prompts, persona and safety; migrations; paywall copy; the native-dependency list; every asset batch; consent and policy copy (new); and any change to `relay/config`.

### 11.3 Frozen interfaces (O-owned after M0)

- `packages/contracts/**`
- `packages/core/src/{result.ts,errors.ts,ports/**,testing/**}`
- root configs: `tsconfig.base.json`, `eslint.config.mjs`, `.dependency-cruiser.cjs`, Prettier, Knip, `turbo.json`, `pnpm-workspace.yaml`, `lefthook.yml`, `.npmrc`, `.nvmrc`, `.gitattributes`
- `pnpm-lock.yaml` and **every** `package.json`
- `apps/mobile/app.config.ts`, `apps/mobile/plugins/**`, `eas.json`, `apps/mobile/src/routes.ts`, `apps/mobile/src/composition/**`, `apps/mobile/src/config/device-models.ts`
- `relay/wrangler.jsonc`, `relay/src/index.ts`, `relay/src/core/**`, `relay/config/**`
- `evals/eval-lock.json` (changed only by gate-produced PRs)
- `.github/workflows/ci.yml`, `CLAUDE.md`, `specs/constitution.md`, `docs/adr/0001–0012`

**CLAUDE.md deltas for O to land:**
- Replace `supabase/config.toml` and edge `_shared/core` with the relay equivalents in the frozen list.
- Drop the Supabase MCP rule.
- Secrets: `wrangler secret put` / `eas env`.
- Drop "CI must be green via required checks" in favour of the merge guard in §9.

### 11.4 Merge order (O integrates; `pnpm verify` + Android Maestro after each merge)

1. **M0** (Dec 7–8). The founder uploads the first AAB to the Play internal track.
2. **W2-S1** (DB, keys, schema v0, migrations, `cipher_version` guard), **W1-S1** (tokens, primitives, rig spike), **W6-S1** (CI jobs, eval harness, legal site on Worker, privacy inventory v0) — Dec 9.
3. **W3-S1** (relay `/turn` with the Anthropic adapter + fixture, `RelayModelProvider`, persona v0 stub, cache layout), then **W5-S1** (challenge/register/refresh, InstallDO bucket + receipts) — Dec 9–10.
4. **W4-S1** (onboarding with consent and age, chat UI + outbox + L0 crisis card, notebook read) — Dec 10.
5. **Closed-test build #1** (Dec 10–11): real streaming chat with local memory v0, attested relay, consent. This starts the Play 14-day clock.
6. **W2-S2** (retrieval, extraction jobs, Forget/Strike/topic wipe, patterns), **W3-S2** (router/fallback/breaker/retry, safety L2, escalation, continuation), **W1-S2** (rig runtime + Rig Lab), **W4-S2** (notebook edit, rituals, report, Brass Drawer) — Dec 11–13.
7. **W5-S2** (RevenueCat, paywall, ink meter, SpendDO breaker, planner + local notifications, widget, background task) and **W2-S3** (backup-core, Keepsake, Android Auto Backup rules, Spare Key) — Dec 13–14.
8. **Native freeze + build #2** (Dec 14).
9. **W3-S3** (persona v1 via Opus offline, errands tool loop, Sunday Letter, Visit Brief), **W4-S3**, **W1-S3**, **W5-S3** (real store products), **W6-S2/S3** (Maestro flows incl. privacy canary and crash-with-crisis-card, store-check incl. 16 KB, generated labels, runbooks) — Dec 15–17.
10. **Build #3 = iOS review candidate** (Dec 18). After that the 03 timeline stands: iOS live around Jan 5, Android around Jan 8–12.

### 11.5 Revised M0 scaffold brief (one session, blocking, Dec 7–8)

**Repo and tooling**
- pnpm 10 + Turborepo workspace with the §11.1 layout.
- Every owned entry file is created as a typed stub at its final path: adapter `index.ts` files, route files, relay route modules, DO classes and feature `index.ts` files.
- tsconfig on TS 6.x with the §7 flags.
- ESLint flat config: typescript-eslint strict, boundaries v7, functional (pure packages), `no-restricted-syntax` (try/catch, enums, `JSON.parse` outside boundaries), `no-restricted-imports` for vendor SDKs, react-native-a11y, i18next `no-literal-string`, check-file kebab-case, size and complexity limits.
- dependency-cruiser rules from §7.
- Prettier, Knip, lefthook (Node scripts), `.gitattributes` with `eol=lf`, `.npmrc` with `minimumReleaseAge` and `onlyBuiltDependencies`, `.nvmrc`, Renovate.
- Claude Code merge-guard hook + `pnpm ship` + post-push audit workflow. This replaces GitHub Pro rulesets.

**Contracts and core v0**
- `result.ts`, `errors.ts` (`AppError` union, `Defect`, `assertNever`, `isRetryable`, `userMessageKey`).
- `ports/{model,embedding,storage,keyvault,vector,fulltext,memory,consent,audit,backup,key-escrow,notifications,attest,entitlements,clock,idgen,logger,live-query}.ts`.
- zod contracts:
  - the SSE union (`meta|mood|delta|tool_call|safety|replace|quota|usage|done|error`, unknown frames skipped);
  - `RelayTurnRequest`; the `Capabilities` and `DataRecipient` schemas;
  - `.sgk` header; consent events; signed config; report payload.
- JSON-Schema snapshots of the contracts, plus fixture transcripts.
- The conformance-kit skeleton and the fixture provider.

**Mobile app**
- Expo SDK 58, bundle ID `com.jcmazza.<codename>`, `runtimeVersion: {policy:'fingerprint'}`, `supportsTablet:false`.
- **Native modules installed now** (the freeze is Dec 14):
  - `expo-sqlite` (SQLCipher + FTS5), `expo-secure-store`, `expo-crypto`, `react-native-quick-crypto` (+ nitro-modules ≥0.36), `react-native-executorch` (telemetry off) with the bundled MiniLM;
  - `@react-native-ai/apple` and `@react-native-ai/android` 0.13.x + `ai@7` (flag-off; **founder native-dependency review**);
  - `expo-notifications`, `expo-background-task`, `expo-widgets`, `@expo/app-integrity`, `expo-age-range`, `expo-local-authentication`, `react-native-purchases`, `@sentry/react-native`;
  - `@shopify/react-native-skia`, `react-native-reanimated`, `expo-haptics`, `expo-audio`, `expo-print`, `expo-sharing`, `expo-calendar`, `expo-localization`, `expo-font`, `expo-updates`, `expo-file-system`.
- **Removed from the old list:** Rive, supabase-js, apple-authentication, Google sign-in, MMKV.
- **Unverified:** whether every listed module supports RN 0.88 New Architecture. If one lags, apply the plan's "drop one SDK version" rule.
- **Config plugins (O):**
  - Android `dataExtractionRules` / backup include-only rules with `disableIfNoEncryptionCapabilities`;
  - iOS DB exclude-from-backup and file protection class C;
  - App Attest entitlement; age-range entitlements;
  - no `USE_EXACT_ALARM` (Play only allows it for alarm apps).
- The composition root is wired to stub adapters. `routes.ts` and stub route files exist for every group. A `(dev)` gallery route is added.
- The DB bootstrap is real from day 1: DEK → `PRAGMA key` → `cipher_version` guard → migrations v0.

**Relay**
- `wrangler.jsonc` with SQLite-backed DO classes `InstallDO`, `SpendDO`, `ReportDO`, `TallyDO`; a KV namespace for route overrides; static assets; Rate Limiting bindings (as pre-filters).
- `src/core`: HTTP and SSE encoder, zod entry validation, env with the `LLM_MODE=fixture` production guard, content-free logger, error mapping.
- `/v1/health` and `/v1/config` real; `/v1/turn` backed by the fixture provider.
- Tests run on `@cloudflare/vitest-pool-workers` (name and version UNVERIFIED; check with Context7). `wrangler deploy --dry-run` runs in CI.

**CI (`ci.yml`, GitHub Actions Free; ubuntu-slim first, with path filters and caching)**
- Static checks (typecheck, ESLint, depcruise, Knip, Prettier, expo-doctor).
- Unit tests (Vitest for packages and relay, Jest + RNTL for the app).
- Contracts snapshot diff and `spec-lint` / `spec-trace`.
- Security: gitleaks, semgrep CE (custom rules: no provider hosts or keys in mobile, no content in logger calls, `LLM_MODE` only in config), osv-scanner, zizmor, actionlint, pinact SHA pins.
- `routes-locked`; `sync-anthropic-caps --check` (non-blocking until W3-S1); the bundle-secret grep on `expo export`; the 16 KB `.so` alignment check on release AABs.

**Specs and ADRs**
- `specs/constitution.md` (C1–C9) plus templates.
- ADRs (MADR minimal):
  - 0001 ownership and frozen interfaces;
  - 0002 local-first data ownership;
  - 0003 history and thinking policy (revised, §0.1);
  - 0004 memory-as-data;
  - 0005 on-device migrations (expand/contract, OTA-safe);
  - 0006 secrets (`wrangler secret put` / `eas env`; agents never touch keys);
  - 0007 errors as values;
  - 0008 module boundaries;
  - 0009 SQLite driver + OpenSSL risk acceptance;
  - 0010 model port and eval-gated swaps;
  - 0011 relay admission and humane limits;
  - 0012 Skia rig replacing Rive.

**Spikes (pass/fail notes appended to the ADRs; M0 runs the first five, W-streams the rest in week 1)**
1. SSE through a Worker into `expo/fetch` on an **Android release APK**, with no buffering or compression on `text/event-stream`.
2. expo-sqlite SQLCipher: open time, wrong-key → `WrongKeyOrCorrupt`, missing cipher → `CipherUnavailable`.
3. Worker CPU per streamed 400- and 2,000-token turn on Free (Workers Logs `cpuTime`).
4. App Attest verify CPU on a cold Free isolate.
5. The Skia rig: 150-vertex mesh + 20-part atlas + scute shader at 60 fps on a low-end Android device and an iPhone.
6. Vector search p95 at 10k on RefDevice-A (≤25 ms) (W2).
7. ExecuTorch 0.11 build on RN 0.88; whether `expo-ai` ships in SDK 58 (W2/W3).
8. Background task opening the DB while locked (iOS) (W5).
9. Android backup/device-transfer exclusion and restore (W2).
10. "Forget" canary scan of DB/WAL/FTS shadow tables (W2).
11. Rate Limiting binding enforcement on Free (W5).
12. Self-hosted OTA on Workers Free (W6).
13. Maestro on Codemagic's free Mac (W6).
14. Preserved-thinking history-editing check vs our thinking-block policy (W3, via the claude-api skill's `preserved-thinking-migration` guide).
15. Haiku 5.5 vs Sonnet 5.5 at effort `low` and `medium` on cost per retained user (W3 day 1).

**Done when**
- `pnpm verify` is green on Windows and in CI.
- The dev build installs on the Android emulator and on the iPhone (EAS cloud build).
- The first production AAB exists.
- The relay deploys to `*.workers.dev` (dev) with the fixture route answering through the attested path; the first registration happens on Android with a dev Play Integrity setup, with probation as the expected fallback.

---

## 12. Founder decisions and actions (all free unless noted)

1. **Approve or defer Workers Paid ($5/mo)** at public launch. Recommended, because the Free plan fails hard at the 00:00 UTC reset during the US evening.
2. **Keep RevenueCat** (free below $2.5k MTR, then 1%) or build StoreKit 2 / Play Billing verification in the relay at a 0% fee. Recommended: keep it.
3. Set the ink-well defaults (`INK_RATE` / `INK_CAP`) and the probation and preview rules.
4. Apply for the Apple Private Cloud Compute entitlement and the Small Business Program. Request a Play Integrity quota increase when the time comes.
5. Accept the Android OpenSSL residual risk (ADR-0009).
6. **Organization vs personal developer accounts.** A D-U-N-S number is free. An organization account removes Google's 12-tester rule and fits Apple 5.1.1(ix).
7. Raise the Anthropic tier before launch. Set Console spend limits on both the dev and prod workspaces.
8. Counsel questions:
   - Whether an E2E-encrypted blob in iCloud Drive breaches 5.1.3(ii).
   - Whether user-owned OS backups count as "collected" on the store labels.
   - CMIA §56.06.
   - Anthropic retention wording; ZDR eligibility.
9. Product questions from the proactive research:
   - Is the first letter at install + 7 days, or on the first Sunday from day 7?
   - Should Shot Day reminders continue beyond 8 weeks if the app isn't opened?
   - A T-3 supply follow-up if the alert isn't marked handled?
   - A quiet-hours shift on rough days?
   - How long to suppress notes after a crisis flag (proposal: 72 h)?

---

## 13. UNVERIFIED register (carry into spikes and ADRs)

- **Cloudflare:**
  - Rate Limiting binding enforced on Free.
  - App Attest verify within 10 ms on a cold isolate.
  - SSE buffering on Workers / `expo/fetch` on Android.
  - Billing for tokens generated before an abort.
  - Invocation logs capturing headers.
  - `@cloudflare/vitest-pool-workers` name.
  - Self-hosted OTA fitting on the Free plan.
- **On-device and storage performance:**
  - On-device vector, FTS and retrieval timings on RefDevice-A; Skia rig frame cost.
  - ExecuTorch on RN 0.88; `expo-ai` in SDK 58.
  - Whether `@react-native-ai/apple` exposes PCC.
  - The Apple FM refusal rate on our GLP-1 sets.
- **Expo modules:** `@expo/app-integrity` maturity at SDK 58; what users see past the EAS Update 1k MAU cap.
- **Anthropic:**
  - Retention wording: "not retained by default" vs "within 30 days".
  - ZDR for a small developer.
  - The raw-SDK field path for server-side fallback "served-by".
  - The preserved-thinking check vs not replaying thinking blocks across turns.
- **Third-party services:**
  - The RevenueCat REST path for entitlement lookup and customer delete (2026).
  - Play Integrity device recall availability.
  - D1 Free limits (not used; ReportDO chosen instead).
- **Legal and policy:**
  - Apple 5.1.1(v) / Google account-deletion rules not applying to account-less apps.
  - Store-label treatment of user-owned backups.
- **Estimates:** all numeric thresholds (fusion weights, Jaccard 0.6, cosine 0.9, the significance table, bucket sizes, breaker levels) are config to be tuned by evals; usage-profile estimates (vectors per install, turns per DAU).

---

## 14. Sources (primary; full lists in each `06-raw-*.md`)

- Cloudflare: Workers limits https://developers.cloudflare.com/workers/platform/limits/ · Workers pricing https://developers.cloudflare.com/workers/platform/pricing/ · Durable Objects pricing https://developers.cloudflare.com/durable-objects/platform/pricing/ and limits https://developers.cloudflare.com/durable-objects/platform/limits/ · KV limits https://developers.cloudflare.com/kv/platform/limits/ · Rate Limiting binding https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ · R2 pricing https://developers.cloudflare.com/r2/pricing/ · Secrets https://developers.cloudflare.com/workers/configuration/secrets/
- Anthropic: data retention https://platform.claude.com/docs/en/manage-claude/api-and-data-retention · errors https://platform.claude.com/docs/en/api/errors · TypeScript SDK https://github.com/anthropics/anthropic-sdk-typescript · model IDs, pricing, sampling/prefill/forced-tool 400s, mid-conversation system messages, 512-token cache minimum, refusal fallbacks: bundled claude-api skill (model table cached 2026-11-03)
- Apple: App Review Guidelines https://developer.apple.com/app-store/review/guidelines/ · App Privacy details https://developer.apple.com/app-store/app-privacy-details/ · App Attest https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server · fraud risk https://developer.apple.com/documentation/devicecheck/assessing-fraud-risk · local notifications https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app · UILocalNotification 64 cap https://developer.apple.com/documentation/uikit/uilocalnotification · Foundation Models acceptable use https://developer.apple.com/apple-intelligence/acceptable-use-requirements-for-the-foundation-models-framework/ · Private Cloud Compute https://developer.apple.com/private-cloud-compute/ · default data protection entitlement https://developer.apple.com/documentation/bundleresources/entitlements/com_apple_developer_default-data-protection
- Android/Google: Auto Backup https://developer.android.com/identity/data/autobackup · Block Store https://developers.google.com/identity/blockstore/android · 16 KB page sizes https://developer.android.com/guide/practices/page-sizes · exact alarms https://developer.android.com/about/versions/14/changes/schedule-exact-alarms · Play Integrity https://developer.android.com/google/play/integrity/overview and device recall https://developer.android.com/google/play/integrity/device-recall · ML Kit GenAI https://developers.google.com/ml-kit/genai · Play Age Signals https://developer.android.com/google/play/age-signals/v3/use-age-signals-api
- Expo: SQLite https://docs.expo.dev/versions/latest/sdk/sqlite/ · SecureStore https://docs.expo.dev/versions/latest/sdk/securestore/ · Crypto https://docs.expo.dev/versions/latest/sdk/crypto/ · Notifications https://docs.expo.dev/versions/latest/sdk/notifications/ · Background task https://docs.expo.dev/versions/latest/sdk/background-task/ · Widgets https://docs.expo.dev/versions/latest/sdk/widgets/ · App Integrity https://docs.expo.dev/versions/latest/sdk/app-integrity/ · Age range https://docs.expo.dev/versions/latest/sdk/age-range/ · Custom updates server https://docs.expo.dev/distribution/custom-updates-server/ · Pricing https://expo.dev/pricing · issues expo/expo#43455, #51329, #51975
- Storage/AI libraries: SQLite FTS5 https://www.sqlite.org/fts5.html · op-sqlite https://github.com/op-engineering/op-sqlite/blob/main/docs/docs/installation.md · sqlite-vec https://github.com/asg017/sqlite-vec/blob/main/site/features/vec0.md · react-native-executorch benchmarks https://docs.swmansion.com/react-native-executorch/docs/0.9.x/benchmarks/inference-time · react-native-quick-crypto https://github.com/margelo/react-native-quick-crypto · react-native-skia hooks https://github.com/wcandillon/react-native-skia/blob/main/apps/docs/docs/animations/hooks.md
- Services and pricing: GitHub Actions billing https://docs.github.com/en/billing/concepts/product-billing/github-actions · runner pricing https://docs.github.com/en/billing/reference/actions-runner-pricing · rulesets https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets · Codemagic https://codemagic.io/pricing/ · Supabase https://supabase.com/pricing · Sentry options https://docs.sentry.io/platforms/react-native/configuration/options/ · RevenueCat https://www.revenuecat.com/pricing/ and restore behaviour https://www.revenuecat.com/docs/projects/restore-behavior
- Law: Washington My Health My Data Act RCW 19.373 https://app.leg.wa.gov/RCW/default.aspx?cite=19.373.010 (others in `06-raw-privacy-compliance.md` §4, some SECONDARY)
- Process: Spec Kit https://github.com/github/spec-kit/blob/main/spec-driven.md · EARS https://alistairmavin.com/ears/ · MADR https://adr.github.io/madr/
