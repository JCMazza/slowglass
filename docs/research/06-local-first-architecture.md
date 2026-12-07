# 06 — Slowglass revised architecture: local-first, free-first, model-agnostic

Status: **proposed** (design doc of record for the 2026-12-06 founder requirements; supersedes the Architecture, Harness-CI and Execution sections of `docs/PLAN.md` where they conflict). Date: 2026-12-06. **Revised the same day by the final editorial review:** relay-evidenced crisis exemption and safety bucket, turn leases, session-start-only limits with grace, sequenced receipts and settlement, per-tier breaker pools, L2 folded into `/v1/turn`, recounted Free capacity, one route table with `locality`, generated adapter manifest, opt-in Android backup, honest erase claims, and a reduced v1 scope. Where this doc, STANDARDS, ALGORITHMS and the privacy spec disagree, this doc's §0–§5 win for runtime behaviour and the privacy spec §6 wins for consent types.
Inputs: `docs/PLAN.md`, `03-plan-review-and-workstreams.md`, `04-*`, `05-asset-pipeline.md`, and the nine raw research notes `06-raw-*.md` (each carries its own source list and [V]/UNVERIFIED tags; this doc inherits them). The gamification spec (`07-gamification-keeping.md`) is out of scope here: this doc only reserves extension points for it (§6.6).

Tag legend: **[V]** verified against a primary source (in this session or by the cited raw note on 2026-12-06), **[V-skill]** verified against the bundled claude-api skill (model table cached 2026-11-03), **UNVERIFIED** not confirmed, needs a spike or a doc check, **[D]** design decision made in this doc.

---

## 0. Decisions at a glance

1. **The phone owns all user data.** Encrypted SQLite (expo-sqlite with SQLCipher and FTS5) holds the ledger, Field Notes, transcripts, embeddings, consent ledger and audit log. No accounts and no sign-up. The install is identified by a hardware-attested key, and there is no server-side user record that holds content.
2. **The cloud is one stateless relay**, a Cloudflare Worker (Free plan to start). It does four jobs: it proves the request comes from a genuine app, meters cost, injects the persona prefix and normalizes the provider's stream. It stores no prompts, outputs, memories or health data. Its only state is counters and key hashes in Durable Objects.
3. **The agent loop runs on the device.** `companion-brain` plans the prompt from local data. Tools (shot log, notes, calendar, PDF) run against the local DB. Each model step is one relay request; the first step of a user turn is admitted and receives a signed **turn lease** that carries every later step of the same tool loop without re-admission (§5.3). This replaces the plan's `get_chat_context` RPC, pgmq worker and scheduler.
4. **One `ModelProvider` port.** Adding a provider takes one adapter folder, one capability descriptor, one config entry, a green conformance kit, an eval-lock entry and, for a new data processor, a consent and policy bump. Claude is the default and is reached through `@anthropic-ai/sdk` inside the relay adapter. No code outside an adapter folder can import a vendor SDK: dependency-cruiser and ESLint block it in CI.
5. **Smartness stays in the cloud and privacy stays local, with parity shown per feature (§3).**
   - Generation that needs judgement stays on frontier cloud models: chat, the Sitting, Table Talk, Visit Brief, the Sunday Letter, extraction and the crisis classifier.
   - Anything that reads stored memory runs on the device: retrieval, embeddings, patterns, anti-repetition, the crisis L0 screen, the proactive planner and the ledger.
   - There is no on-device generative Hollis in v1. Small on-device models would break the Same Friend Pledge and the safety thresholds. This is normative for every doc (privacy spec, STANDARDS, ALGORITHMS, policy): when cloud AI is declined or unavailable, Hollis speaks in **Letters mode** (authored lines plus the letter-later outbox). A future `chat.local` route needs its own spec, a pass^3 safety eval, an eval-lock record and a policy bump; CI fails if any `chat.*` chain contains a device entry without an eval-lock record.
6. **Free-first.** Development and closed testing cost $0/month. The only unavoidable costs are Apple ($99/yr), Google ($25 once) and pay-per-use LLM tokens. Dropped:
   - Supabase, GitHub Pro, Rive (replaced by a Blender-authored rig played back with Skia and Reanimated), Expo paid plans, Maestro Cloud and ElevenLabs. The self-hosted OTA server is deferred: v1 uses EAS Update Free (1,000 MAU) until MAU nears the cap.
   - On the Workers Free plan the relay supports roughly **2.9k–8.7k DAU** (plan for ~3k) once every request type is counted (§5.7), and an overrun is a fleet-wide outage until 00:00 UTC (Error 1027). **Plan of record: Workers Paid ($5/mo) from the first public build, plus a custom domain (~$10/yr) so the free zone WAF shields the unauthenticated endpoints.** Both need founder approval (§12); until approved, the SpendDO request-budget level (§5.4) sheds background routes first.
7. **Humane abuse control.**
   - App Attest and Play Integrity establish identity; devices that can't attest get a probation tier, never a block.
   - A cost-denominated token bucket per install may go negative. Limits are checked only at **session admission**; an admitted session gets a bounded grace (no quota refusal mid-conversation) and every tool step of an admitted turn rides a signed lease, so Hollis always finishes his thought.
   - A daily spend breaker degrades service gracefully, applies only to **new sessions**, and never cuts a stream or changes a running session's model.
   - Retries happen only before the first byte, with jittered backoff; mid-stream errors continue seamlessly on the next chain entry.
   - Crisis turns are never refused. The **relay** decides the crisis exemption from its own evidence (its L0 copy, its L2 label, or a relay-set `crisisUntil` flag), and exempt turns draw on a separate, bounded per-install safety bucket, never the normal one. A client cannot buy unmetered Sonnet by labelling a turn "crisis".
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
| Rate-limit algorithm | relay-scale: µUSD token bucket with debt and receipts. spec-dsa: GCRA | **One continuous-refill µUSD bucket with debt** (mathematically GCRA-equivalent; no separate request-rate GCRA in v1), 1 DO call per admitted turn via sequenced signed receipts; tool steps ride a turn lease | Cost-denominated, so model-agnostic; O(1); one limiter instead of three |
| Breaker thresholds | 70/100/150% vs 80/100 with recovery at 70 | **L1 ≥70%, L2 ≥100%, L3 ≥150% or spend-limit 429; step down only after 15 min below (threshold − 10 points); every level applies at session admission only** | Hysteresis prevents flapping; running sessions keep their model |
| Notification budget | 56 vs 48 | **≤48 planned, 8 reserved** (iOS cap 64) | Avoids the unresolved question of which 64 iOS keeps |
| Android backup | local-storage: `allowBackup=false`. backup-sync: `true` with include-only rules | **Opt-in (privacy spec D5).** The manifest has `allowBackup=true` with include-only rules for `files/backup/` and `disableIfNoEncryptionCapabilities=true`, but the app writes `latest.sgk` there **only while `backup.os` is granted**; otherwise the folder is empty. The live DB, SecureStore and keys are always excluded. | Keeps Android's free E2E backup available without sending health data to Google before consent |
| iOS automatic iCloud Drive snapshot | backup-sync: yes. privacy-compliance: Apple 5.1.3(ii) forbids PHI in iCloud | **Off in v1.** The `icloud-drive` adapter exists behind a flag; the user-initiated Keepsake file via the share sheet is the iOS path. Only the backup **key** and `household_id` (no health info) go to iCloud Keychain. | Conservative reading of 5.1.3(ii) [V text]. Enabling it is a config flip once counsel or App Review confirms. |
| Degrade when cloud AI is unavailable or declined | relay-scale L2: on-device Hollis. ondevice-ai: no on-device Hollis | **No generative on-device Hollis in v1.** Degrade to "letter later" (outbox) and authored in-character lines (an offline corpus written with Opus and staff-edited, shipped as OTA JSON) | Same Friend Pledge, safety thresholds, Apple FM acceptable-use rules |
| Thinking blocks | PLAN ADR-0003: never store | **Thinking text is never stored** (display `omitted`). The opaque signed blocks are kept **locally only** for verbatim replay to the same model, excluded from export and backup. Whether dropping them across turns trips the "preserved thinking" history-editing check is **UNVERIFIED**, so W3 checks it on day 1. | The skill: pass blocks back unchanged; blocks are model- and conversation-scoped [V-skill] |
| Report storage | privacy-compliance: D1 | **A `ReportDO` (SQLite-backed Durable Object) with an alarm-driven 90-day purge** | DO Free limits are verified; D1 Free limits were not re-checked today (UNVERIFIED) |
| OTA | free-stack: self-hosted Expo Updates on Worker + R2. Final review: scope | **EAS Update Free in v1** (1,000 MAU, no overage). `ota/` is built only when MAU nears 1k | Removes a code-signed update server from the launch critical path |
| Crisis exemption | relay-scale: device-labelled crisis turns bypass every bucket | **Relay-evidenced only** (§5.3): relay L0, relay L2 or a relay-set `crisisUntil`. Exempt turns use a bounded safety bucket | A device label is forgeable; the safety bucket bounds exempt spend without ever refusing a crisis turn |
| Error union | 06 `ModelError` (snake_case + flags) vs STANDARDS `ProviderError` | **`ProviderError` from STANDARDS §4.2** plus a new `StreamDropped` code; aborts → `CancelledError`, missing consent → `ConsentError` | One taxonomy; flags come from `PROVIDER_POLICY` |

---

## 1. Principles (go into `specs/constitution.md`)

- **C1 Local-first with proven parity.** Data that can live on the device does, but only where a stated parity argument holds (§3). A gap is either closed or recorded as "worse, accepted" with a founder sign-off.
- **C2 Hollis finishes his thought.** Quotas, breakers and budgets are checked only at session admission. An admitted session has a bounded grace (no `quota` refusal for later turns within it), tool steps ride a turn lease, and a breaker level never changes a running session's model. Nothing cuts a stream that has started.
- **C3 Safety is never refused and never depends on the network.** The crisis card, the L0 screen and the 988/741741/911 resources are bundled, and every degraded surface carries a plain 988/741741 line. Relay-evidenced crisis turns never debit the normal bucket and are never refused; their spend is bounded by a separate per-install safety bucket that L3 does not switch off.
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
    OnDev["OnDeviceProvider adapters<br/>(port ready; none installed in v1;<br/>narrow tasks only, eval-gated)"]
    Emb["Embedder: MiniLM-L6 via ExecuTorch<br/>(bundled, all devices)"]
    DB[("Encrypted SQLite<br/>expo-sqlite + SQLCipher + FTS5<br/>ledger, Field Notes, messages, embeddings,<br/>consent ledger, audit, outbox")]
    KV["KeyVault: SecureStore<br/>DEK AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY"]
    Notif["Local notifications + planner<br/>(expo-notifications, background task)"]
    Backup["Backup (opt-in): .sgk snapshots<br/>Keepsake file / Android Auto Backup"]
    Widget["Widget snapshot<br/>(no health data)"]
    RC["RevenueCat SDK<br/>(configured only when the paywall opens)"]
  end

  subgraph Edge["Cloudflare (stateless, content-free)"]
    Relay["Worker: relay<br/>auth, admission, persona inject,<br/>encode, retry/fallback, normalize to SSE"]
    InstallDO[("InstallDO (per install, one row)<br/>pubKey, counter, tier, buckets, seq")]
    HouseholdDO[("HouseholdDO (per HMAC(household))<br/>≤3 attested installs")]
    SpendDO[("SpendDO (per UTC day)<br/>spend by tier, requests, breaker level")]
    ReportDO[("ReportDO<br/>reports, 90-day purge")]
    TallyDO[("TallyDO (per day)<br/>anonymous crisis-referral counts")]
    Static["Static assets (no Worker run): legal pages,<br/>signed config/kill-switch/route-override JSON"]
    WAF["Zone WAF on custom domain<br/>(1 free rate-limit rule + custom rules)"]
  end
  EASU["EAS Update Free (v1 OTA)"]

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
  WAF --> Relay
  Relay --> InstallDO
  Relay -. "Member grant only" .-> HouseholdDO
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
  D->>D: warm set (prefetched after turn N) + send-time delta: FTS5 bm25 + entity aliases on the NEW message (≤10 ms), vector query if the embedder is warm (≤60 ms cap), RRF fuse
  D->>D: pack context (greedy by value/token), byte-stable render
  D->>R: POST /v1/turn {route, personaVersion, sessionId, sessionStartedAt, messages, userBlock, clientTurnId, step, lease?, prevReceipt} + session token (+ iOS assertion)
  R->>R: verify token, per-route body cap, reject system/operator roles, relay L0 on last user message
  R->>I: admit(session?, est, prevReceipt, crisisEvidence)  [the only DO call; skipped when a valid lease is presented]
  I-->>R: ok + lease{turnId, stepsLeft, exp} (bucket may go negative)
  par in parallel (subrequests of the same invocation)
    R->>A: messages.create(stream) with persona prefix (1 h cache) + device messages
    A-->>R: SSE events
    R->>A: safety.classify (L2) on the last user message (≤8k chars)
    A-->>R: label
  end
  R-->>D: normalized SSE: meta, delta…, ckpt{seq, chars, ck, exp} at sentence ends (≥ every 200 chars), ": hb" after 10 s silence, safety{…, outputLabels?} if flagged, usage, quota{receipt(seq)}, done
  R->>R: output-side L0 (method/encouragement set) over emitted text; on overrun or no delivered receipt: settle via ctx.waitUntil (rare)
  D->>D: persist message, turn_context receipt, utterance ledger
  D->>D: post-turn prefetch (embed + hybrid retrieval → warm set for turn N+1)
  Note over R,A: 429/529 before first byte: jittered retry then fallback chain.<br/>Error mid-stream: auto-continue on the next chain entry inside the same response (no replace).<br/>Refusal: replace + escalate (Haiku to Sonnet).
```

---

## 3. (b) Feature placement and parity

"Leaves the device" names every recipient. Cloudflare sees content only in isolate memory during the request; Anthropic keeps API data "up to 30 days, not used for training", and flagged content may be kept up to 2 years [V Anthropic retention page; the conflict with the Privacy Center is noted in relay-scale R4]. The old design is PLAN.md plus the 03 amendments: Supabase Postgres, edge functions, pgmq and pg_cron.

| Feature | Where it runs (v1) | Data that leaves the device | PARITY vs the old server design (or how the gap is closed) |
|---|---|---|---|
| **Chat (Pane)** | Device: L0 screen, retrieval, context packing, tool loop, persistence. Relay: auth, persona prefix, encode, stream normalize, L2 classifier, output-side check. Model: Haiku 5.5 default, sticky escalation to Sonnet 5.5 (eval decides the paid default on day 1) | User turn, packed context block (selected Field Notes, Temperament, House Rules, recent history), tool results → relay (memory only) → Anthropic | **Equal quality:** same models, routes, 1 h persona cache and per-user cache breakpoints (§5.6). **Retrieval on the actual message:** a warm set is prefetched after turn N, and at send time a delta retrieval runs on the *new* message (FTS5 bm25 top 20 + entity aliases ≤10 ms always; vector query if the embedder is warm, 60 ms cap), fused by RRF. Parity is claimed only once the memory eval's **topic-shift recall** case set passes ≥90%; until then this row reads "Equal, pending EVAL-memory/topic-shift". **Latency:** no `get_chat_context` round trip. **Images:** routes with `input.image` have a 4 MB body cap; after the session boundary the image is replaced in replayed history by `{image_ref, caption}`. **Resume gap closed:** the relay auto-continues inside the response on upstream errors; if the client drops, the device holds the relay-emitted text up to the last `ckpt` cut in the encrypted `message.raw_tail` column (never the display text) and the outbox automatically sends a checkpoint-signed `continuation` built from `raw_tail` (no button; SPEC-025 SG-NET-029/044). |
| **Guard (SPEC-023)** | Device: `companion-brain/src/guard/` decorates every `ModelProvider` stream; sentence splitter, slot rendering, pre-display validators (first is `crisis_output`, which uses the relay's A7 output method/encouragement pattern set so a lost `replace` cannot let method content through), one-sentence hold-back (`standard`) or whole-reply hold (`strict`), post-turn `review()`, memory write gate. No network, no provider name read | None (the Guard runs on device) | **Better:** identical behaviour across providers by construction; works with any future on-device route. |
| **Reference Shelf (SPEC-023)** | Device: bundled, clinician-reviewed health cards (`content/reference-shelf/`, FTS5 `fts_shelf`), plus `SHELF_LINK_TOPICS` (allowlisted MedlinePlus link-only topics) for `shelf_empty` turns | Packed cards go to the model inside the turn, like other context | **Better:** no third-party query reveals health topics; works offline. |
| **Output L2 labels (SPEC-023)** | Relay: `medical_advice`, `weight_praise`, `harmful_plan_agreement` ride the **existing** output L2 call on the completed assistant text (Crisis row); returned in the `safety{outputLabels}` frame before `done`; 3 s cap, then `done` without labels (`l2.output.skipped`) | None new (same call, same recipient) | **Equal cost:** about +30 schema tokens per turn, no new call. |
| **Memory: extraction** | Device job runner, triggered when a session goes idle for 10 min in the foreground, on app background (if the OS grants time), in the background task, and **started without blocking at app foreground** if a job is pending. Haiku 5.5 structured output via relay route `extract.notes`. Tombstone check and injection filter run locally | The session transcript (already sent once in chat) → Anthropic | **Equal quality:** same model and schema. **Timing:** the first turn of a session **never awaits** an extraction job (SG-MEM requirement in SPEC-011). If extraction hasn't landed when the user sends, the previous session's un-extracted tail (last N turns, budgeted by H7) is packed as context instead, and notes merge when the job lands. The nightly Batch discount is lost (≈$0.0006/session; immaterial). |
| **Field Notes (pencil/ink, Amend/Strike/Press, search)** | Device: bitemporal `field_note` table, FTS5 and vector search | None (only the subset packed into a turn) | **Better:** search runs offline; bitemporal columns ship now and "as believed at T" queries follow in v1.1. Forget is physical (FTS5 `secure-delete`, `secure_delete=ON`, vector swap-remove, WAL truncate). |
| **Memory Receipts ("Why that?")** | Device: `turn_context` row per assistant message | None | **Equal**, plus the model and provider are recorded per message for attributability across swaps. |
| **Open Threads** | Device: `open_thread` with partial index `ot_open`; follow-ups through the local notification planner | None (a due thread may be packed into a turn) | **Equal:** closed threads can't be reached by the hot query. **Better:** closing a thread cancels its pending notification at once (the server checked at send time). |
| **Anti-repetition** | Device: utterance ring buffer (500), avoid list (≤300 tokens) injected before generation; SimHash/MinHash plus cosine post-check for non-streamed text only | The avoid list inside the turn | **Equal** (same prevent-don't-regenerate rule from 03 §1A-1). Post-checks run in about 2–4 ms locally. |
| **Patterns ("Hollis noticed", Week Dial)** | Device: SQL window functions over `dose_log` and `checkin`; rules: ≥3 cycles, ≥4/7 days logged per cycle, missing ≠ zero | None | **Equal:** same SQL logic in SQLite. Evidence shown from local rows. |
| **Errands T0–T3** | Device tool loop; the policy engine lives in `companion-brain`. T0 reads the local DB; T1 is a local write with undo; T2 shows a confirmation card (calendar via OS, PDF via `expo-print`, drafted message via share sheet; the user sends); T3 is never allowed (money, dosing, contacting third parties, anything during crisis). Optional Anthropic `web_search` server tool with `allowed_domains`, only on route `errand.research`, only for providers whose capabilities include it | Tool *results* the model needs; web-search queries go to Anthropic | **Equal.** The audit table becomes the local hash-chained `audit_log`. **Better:** tool execution never leaves the phone. If the fallback model lacks web search, the errand returns "couldn't look that up", typed `unsupported`. |
| **Proactive notes (Notes on the Doormat)** | Device: pure planner `planProactive` + `reconcile` against scheduled local notifications (≤48 planned). Drafts: one structured Haiku call covering the next 36 h, made while the app is open or in the background task; **validated against current data when the note is opened**. **Generate-on-open:** if no validated draft exists and the device is online with consent, a fresh `proactive.draft` streams while the doormat animation plays (SPEC-017). The template is used only offline or at breaker L1+ | Draft inputs (trigger plus minimal context) → Anthropic | **Better:** checked at read time against live data (the server used data up to 24 h old), stale notes are cancelled instantly, and a lapsed user still gets a fresh, personal note. **Gaps:** OEM battery savers on Android may delay delivery; the horizon ends if the app is never opened (Shot Day is scheduled 8 weeks ahead). No push server, no push tokens. |
| **Sunday Letter** | Device: local Sunday notification (doesn't depend on the letter being ready); drafted Saturday night in the background task, else streamed as handwriting on open, else an offline skeleton; "What I noted this week" memory approval is built locally | The week's selected notes and summaries → Anthropic (Sonnet route) | **Equal quality** (same model and prompt). **Gap:** the 50% Batch discount is lost (≈$0.033/letter; Batches also keep results 29 days and aren't zero-retention eligible, so they're avoided anyway). |
| **The Ring (Shot Day ritual, Ring Card)** | Device: ritual flow, ledger write, ring count derived from `dose_log`; card composited with Skia snapshot | None (the user may share the card) | **Equal.** Works offline. |
| **Table Talk** | Same as chat, route `chat.rehearsal` (Sonnet) | Same as chat | **Equal.** |
| **Visit Brief** | Device: question capture, ledger summary (doses, side effects); prep turn via relay; PDF rendered on device (`expo-print`); share sheet; debrief → Field Notes | The prep context → Anthropic | **Better:** the PDF and the health summary never sit on a server. |
| **Supply Crate** | Device only: running dose count, runout and prior-authorization dates, alerts at T-7 and T-14, call scripts from an authored corpus | None | **Better:** no model and no network needed, so it is fully offline. |
| **Customization (Temperament Studio, Look, "Describe it", widget)** | Device: sliders, House Rules and banned words stored locally and rendered into the per-user block; version rollback via local history; Look rendered by the Skia rig. "Describe it" runs on-device (Apple FM / Gemini Nano structured output) where it passes the ≥99% schema-valid gate, else Haiku via relay | The description text (cloud path only) | **Equal.** The on-device path for capable phones only adds privacy. |
| **Billing and ink-well meter** | RevenueCat SDK on device (`household_id` = random UUIDv4 as app user ID), configured only when the paywall first opens (S0 shows a static price plate). Relay looks up the entitlement via RevenueCat's REST API on token refresh with a **read-only** key, caches it 24 h in the InstallDO, and grants Member only to **attested** installs in the household's `HouseholdDO` set (≤3, newest evicts oldest; matches "Hollis has moved"). The ink-well shows signed `quota` receipts | Purchase data → Apple/Google/RevenueCat; `household_id` → relay (stored only as an HMAC) | **Equal:** the server webhook-to-entitlements table becomes an on-demand lookup. **Gap (no accounts) closed by** `household_id` inside the backup (and in Keychain/Block Store escrow if the escrow module makes the native freeze, §6.5), RevenueCat "Transfer to new App User ID" restore and a Restore button. A leaked `household_id` grants at most 3 attested installs. The RevenueCat REST path is UNVERIFIED. |
| **Crisis** | Device L0: Aho–Corasick over two normalized views, offline, shows the bundled crisis card (988/741741/911). Relay: its own L0 copy (prebuilt automaton in the bundle) on the last user message, plus L2 as a subrequest of `/v1/turn` (target recall ≥0.98 ×3 runs). **Output side:** a relay L0 pass over Hollis's outgoing text with a separate method/encouragement pattern set (severity ≥2 → `replace` with the authored safe response + `safety` frame), and L2 on the completed assistant text. The exemption from the normal bucket is granted only on relay evidence (§5.3). Every degraded surface (dozing card, letter-later, ink soft landing, 1027) carries a plain 988/741741 line (SG-CRS-008) | User turn and Hollis's reply → Anthropic (classifier); anonymous daily count → TallyDO | **Better:** the card works in airplane mode and during a provider outage, and replies are screened, not only inputs (SB 243 §22602 protocol). |
| **Report message** | Device: per-message report; the user previews exactly what is sent. Relay → `ReportDO` (90-day purge, no install ID); the user gets a receipt code (the only handle for withdrawing the report). No email field. An unticked option "Let Slowglass keep a de-identified copy to test Hollis" is the only path to eval reuse | The reported message plus an optional note → our ReportDO | **Equal** for store duties (Google AI-content report, Apple 1.2) with less data. Without the opt-in, reports are purged at 90 days with no eval reuse. |
| **AI disclosure** | Device: O(1) timer with injected clock: at session start (at most once a day) and every 3 h (NY §1702). Injected as a mid-conversation system message, so the cache survives [V-skill: Haiku 5.5 and Sonnet 5.5 support them] | None beyond the turn | **Equal.** |
| **Consent and privacy policy** | Device: append-only consent ledger (`consent_event`), O(log n) latest lookup; consent screens generated from provider `DataRecipient` descriptors; in-app policy screen plus a web copy; "Who has seen my data" log | Nothing (the consent state goes only as a recipient allowlist in request metadata) | **Better:** consent is keyed to recipient + disclosure hash, so adding a provider forces re-consent. Fallback only goes to recipients already consented. |
| **Backup** | Device: `.sgk` snapshots (AES-256-GCM, 1 MiB chunks, per-snapshot key wrapped by backup key BK). **Opt-in** Android Auto Backup (E2E only) of the snapshot; iOS user-initiated Keepsake file via the share sheet; Spare Key (128-bit, printable card) for cross-platform | Ciphertext only, to user-owned storage | **Worse, accepted (founder rule: no accounts):** no server backups or PITR. Closed partly by Android E2E backup **offered in-world after the first Ring or day 3** (never during onboarding), a gentle (guilt-free) monthly Keepsake prompt, and BK escrow in iCloud Keychain / Block Store so a Keepsake opens on a new phone with no typing (if the escrow module misses the native freeze, v1 restore needs the Spare Key; §6.5). |
| **Export / delete** | Device: "Export my data" (JSON + Markdown + PDF via the backup pipeline, unencrypted, with a warning); "Erase everything" = close DB, delete db/-wal/-shm, destroy DEK and BK, delete local snapshots, write an `erased` tombstone (epoch + nonce) to the backup folder and Block Store and call `BackupManager.dataChanged()`; relay `POST /v1/forget-device` deletes the InstallDO and the household slot; RevenueCat customer delete via relay (separate scoped key) | Erase request → relay → RevenueCat | **Better:** immediate for everything we and the phone hold. **Honest limits:** Keepsake files saved elsewhere still open with the Spare Key (offer "Retire my Spare Key", which rotates BK), and the phone's own cloud backup may hold an encrypted copy until its next backup; restore refuses any snapshot older than a present `erased` tombstone. |
| **Onboarding (Door, age, consent, the Sitting)** | Device: static price plate, `expo-age-range` (Declared Age Range / Play Age Signals) with DOB fallback, consent flow (§4.7); the Sitting is route `chat.sitting` (Sonnet first, Haiku fallback) with structured pencil notes. Attestation is prepared content-free in advance (key generated and challenge fetched at S2, Play Integrity provider warmed) and `/v1/register` fires the instant S4 is granted, in parallel with the transition animation | Sitting turns → Anthropic (after consent) | **Equal.** Every new install, including probation, gets a fixed Sonnet allowance for the Sitting (15 turns in the first 24 h), so the bonding moment is never on a weaker model. Budget: first Sitting reply TTFT p95 < 2 s. Anonymous auth and Sign in with Apple/Google are removed. |
| **Declined cloud AI ("Keep everything on this phone")** | Device: rituals, logs, notebook (manual notes), Supply Crate, Shot Day, patterns, crisis, export/erase, report; Hollis speaks only authored lines (Letters mode) | Only a user-previewed report and the content-free crisis tally, each with an anonymous one-shot proof (no install registration) | Required by Apple 5.1.1(iv): the app stays useful. Generative Hollis needs cloud consent. |

---

## 4. (c) Model-agnostic layer

### 4.1 Shape

- **One port, two sides.**
  - `packages/core/src/ports/model.ts` is imported by both the app and the relay.
  - **Relay adapters:** `anthropic`, `openai-compat` (other hosted APIs, Workers AI, vLLM/Ollama for the founder's fine-tune) and `fixture`.
  - **Device adapters:** `relay`, which makes the whole relay look like one provider. On-device adapters (`ai-sdk-bridge` for Apple FM / Gemini Nano through `@react-native-ai/*` + AI SDK v7; `executorch-llm` or `llama-rn` for local or fine-tuned LLM/VLMs, which have no AI SDK provider) are supported by the port and the manifest but **none is installed in v1**: no v1 route needs one, and each is a native dependency that ships in a later store build.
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

Errors use `ProviderError` from STANDARDS §4.2 (one taxonomy); consent uses the `ConsentToken` from the privacy spec §6.1 (canonical, frozen in `packages/contracts/src/privacy`). This sketch references them and does not restate them.

```ts
import type { Result } from '../result';
import type { Clock, RedactingLogger } from './infra';
import type { ProviderError, ConsentError, CancelledError } from '../errors/taxonomy';
import type { ConsentToken } from '@slowglass/contracts/privacy';

/** Open, branded: registered by the generated adapters.manifest.ts (one adapter.json per adapter folder). */
export type ProviderKind = string & { readonly __brand: 'ProviderKind' }; // 'anthropic', 'openai-compat', 'relay', 'fixture', 'executorch-llm', …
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

/** Errors a provider may emit. Retry/fallback/breaker flags come from PROVIDER_POLICY (STANDARDS §4.3), never from the error.
 *  ProviderCode gains 'StreamDropped' (partial text kept, continuation follows). */
export type ModelStreamError = ProviderError | ConsentError | CancelledError;

export type Part =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; dataB64: string; longEdgePx: number; widthPx: number; heightPx: number } // EXIF stripped; base64 in the JSON contract
  | { type: 'image_ref'; imageRef: string; caption: string } // replaces an image in replayed history at the next session boundary
  | { type: 'tool_call'; id: string; name: string; args: unknown }
  | { type: 'tool_result'; callId: string; content: readonly Part[]; isError: boolean }
  | { type: 'reasoning'; provider: ProviderKind; modelKey: ModelKey; opaque: unknown }; // replay verbatim to same model only

/** Only 'user' and 'assistant' come from the device. System-level text is never device-supplied:
 *  operator notes are an enum the relay renders from versioned templates in relay/src/persona/. */
export interface Message { readonly role: 'user' | 'assistant'; readonly parts: readonly Part[] }
export type OperatorNote =
  | { kind: 'ai_disclosure'; at: number }
  | { kind: 'session_wind_down' }            // injected by the relay itself when the ink meter crosses zero (§5.3)
  | { kind: 'local_time'; isoLocal: string }
  | { kind: 'late_delivery'; writtenAtIsoLocal: readonly string[] } // SPEC-025 SG-NET-009: one entry per coalesced letter, ≤ 20
  | { kind: 'go_on' };                       // SPEC-025 "Ask him to go on" / SG-NET-046: history carries only the Guard-released text
export interface SystemSegment { readonly id: string; readonly text: string; readonly stability: 'frozen' | 'session' | 'turn' }
export interface ToolSpec { readonly name: string; readonly description: string; readonly inputSchema: JsonSchema; readonly strict: boolean }

export interface ModelRequest {
  readonly system: readonly SystemSegment[];        // persona segments are added by the relay, never sent by the device
  readonly messages: readonly Message[];            // append-only, canonical serialization (cache stability)
  readonly tools?: readonly ToolSpec[];             // sorted by name
  readonly operatorNotes?: readonly OperatorNote[];
  /** Honoured only where caps allow. Anthropic 5.5 (forced choice → 400 [V-skill]) maps 'required'/{name} to 'auto' plus an
   *  instruction, deterministically; adapters with no mapping return CapabilityMissing (fallbackable), never a 400. */
  readonly toolChoice?: 'auto' | 'none' | 'required' | { name: string };
  /** Honoured only where caps.sampling; set per model family by the PromptProfile (dropped for Claude 5.5). */
  readonly sampling?: { temperature?: number; topP?: number };
  readonly output?: { type: 'text' } | { type: 'json'; name: string; schema: JsonSchema };
  readonly maxOutputTokens: number;                 // generous; capped by route policy
  readonly effort?: Effort;
  readonly cache?: { ttl: '5m' | '1h' };
  /** "Finish his thought" (Continuation v2, SPEC-025 §6.1; replaces {partialText, contSig}). text === message.raw_tail, the exact
   *  text the relay EMITTED up to the last ckpt cut, never display text. ≤ 12_000 chars (cfg.net.continuationMaxChars; founder
   *  decision F9). The relay verifies the checkpoint chain and HMAC over text, checks `withheld` ranges, renders each as
   *  "[a line was set aside]" inside a delimited, escaped quote block. Markers-mode turns only: strict/schema turns are re-issued
   *  fresh (SG-NET-047); a withheld dosing/praise/crisis range ⇒ a `go_on` step instead (SG-NET-046). */
  readonly continuation?: Readonly<{
    text: string;
    cuts: readonly number[];                        // cumulative chars at ckpt 1..seq; strictly increasing; last === text.length
    seq: number; ck: string; exp: number;           // last checkpoint's seq, HMAC and expiry (emit + 24 h)
    withheld: readonly (readonly [start: number, end: number])[]; // Guard-withheld UTF-16 ranges, sorted, disjoint, within [0, last cut]
    labelPrior?: true;                              // ask for output L2 labels on the prior partial text (SG-NET-049)
  }>;
  readonly meta: { route: RouteId; sensitivity: 'none' | 'user-content' | 'health' | 'crisis'; turnId: string; background: boolean };
  // meta.sensitivity is a hint for routing on the device; the relay never grants an exemption from it (§5.3).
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
  | { type: 'error'; error: ModelStreamError; afterFirstToken: boolean }; // terminal

/** ConsentToken (privacy spec §6.1) is minted only by packages/privacy; one token per recipient key. */
export interface CallContext { signal: AbortSignal; deadlineMs: number; clock: Clock; log: RedactingLogger; consent: readonly ConsentToken[] }

export interface ModelProvider {
  readonly kind: ProviderKind;
  capabilities(model: ModelKey): Capabilities | undefined;                     // O(1)
  /** Never throws. Exactly one terminal event ('finish' | 'error'), and it is last. */
  stream(model: ModelKey, req: ModelRequest, ctx: CallContext): AsyncIterable<ModelEvent>;
  probe?(model: ModelKey, ctx: CallContext): Promise<Result<void, ModelStreamError>>; // on-device: tiny real call, cached per app session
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
  embed(texts: readonly string[], ctx: CallContext): Promise<Result<Float32Array[], ModelStreamError>>;
}
```

**Ports added by SPEC-023 and SPEC-025** (full sketches in those specs' §6.1; O-owned once frozen):
- `ports/guard.ts`:
  - `GuardrailPipeline`: `stream(inner: ModelProvider, …)` **wraps** any provider and emits `GuardedEvent`s (`release`/`swap`/`withheld`/`holding`), plus `review()` after the reply. `ModelProvider` itself is unchanged.
  - `ClaimVerifier`: optional model-based (NLI) check. The default adapter is `rule-only`, which returns `CapabilityMissing`, so the check is skipped.
  - `MemoryWriteGate`: `gate(candidate, transcript)` runs before any Field Note write.
- `ports/connectivity.ts` (`Connectivity`):
  - `current()` (O(1), cached), `subscribe(fn)`, `reportOutcome({ok, ttfbMs?, edgeReached})` (passive evidence).
  - `probe(signal)`: a single-flight **direct `fetch` GET of `/v1/health` with an exact-body check**, not NetInfo's reachability checker (SG-NET-037).

**Invariants** (the conformance kit `packages/core/src/llm/conformance.ts` replays recorded golden streams per adapter and asserts these):
1. Exactly one terminal event, and it comes last.
2. `tool_call_*` events for an id are ordered start, deltas, end.
3. `usage` comes before `finish`.
4. No events after abort.
5. `stream()` never rejects. The adapter's one try/catch maps to `AdapterBug`.
6. Log lines contain only allowlisted fields.
7. `replace` is emitted only after `finish{reason:'refusal'}` or a relay output-safety intervention; a mid-stream error never produces `replace`.
8. Forced tool choice on a provider whose caps lack it yields the deterministic mapping, never a 400.
9. **Relay SSE frames (SPEC-025/023):**
   - The relay emits a `ckpt` frame `{seq, chars, ck, exp}` at each sentence end and at least every 200 emitted characters. `chars` is the cumulative UTF-16 units the relay **emitted**, not what was shown.
   - SSE comment lines (`: hb`) are allowed: a heartbeat after every 10 s of silence. The H2 decoder drops them before zod but records `lastFrameAt`.
   - The `safety` frame gains an optional `outputLabels` field and is still sent before `done`, so invariant 1 holds.

Goldens cover: text, parallel tools, refusal, **mid-stream 529 → seamless continuation with no `replace` frame**, length cut, a vision round trip, a 3-photo session, and requests carrying role `system`/`operator` or an unsigned continuation (→ `InvalidRequest`). The vision golden catches silent SDK changes such as the reported AI SDK image drop.

### 4.3 Adapters (what each maps)

- **`anthropic` (relay, `@anthropic-ai/sdk`, minor pinned, `maxRetries: 0`):**
  - **Request:**
    - Frozen system segments get `cache_control` (`ttl: '1h'` on the persona).
    - Relay-rendered `OperatorNote`s become `role:'system'` messages inside `messages[]` (the device cannot send system text).
    - `effort` maps to `output_config.effort`. Thinking stays adaptive, so the field is omitted.
    - `output: json` maps to `output_config.format`.
    - Tools carry `strict: true`. `sampling` is dropped (caps.sampling false); `toolChoice: 'required' | {name}` maps to `auto` plus a one-line instruction.
    - `metadata.user_id` = HMAC(k, iid‖utcDate): rotates daily, so a processor cannot assemble a long-lived per-install profile, while same-day abuse tracing still works.
    - Server-side `fallbacks: 'default'` with the beta header only on Sonnet 5.5 routes [V-skill].
  - **Decode:** raw `messages.create({stream:true})` events.
    - `text_delta` → `text_delta`.
    - `input_json_delta` fragments are pushed to an array, then one `JSON.parse` when the block ends. This is O(A), versus O(A²) for snapshot re-parsing.
    - `thinking` → `reasoning_block`.
    - `stop_reason:'refusal'` → `finish.refusal`.
    - Usage includes cache read and write.
  - **Errors:** mapped from typed SDK classes, never by string-matching, except a known list for context overflow. The monthly spend-cap 429 (`enforced_spend_limit_reached`) → `QuotaExhausted`.
- **`openai-compat` (relay, `openai` SDK, custom `baseURL`):** covers other hosted APIs, Workers AI, OpenRouter for evals only, and vLLM/Ollama for the founder's fine-tune.
  - Host quirks live in capability descriptors plus a small `quirks` table, not in code branches. Examples: Ollama takes base64 images only and has no `tool_choice`; vLLM needs `--enable-auto-tool-choice`. Forced tool choice, grammar-constrained output and sampling are passed through where caps allow, so a small or fine-tuned model runs at full quality.
  - **Self-hosted fine-tune** (`self-hosted-hollis`): Slowglass itself then holds content in transit, so it is a `DataRecipient` with `legalName` = Slowglass LLC and `retentionDays: 0`. The adapter's conformance probe enforces a deployment checklist: vLLM request logging off (flag name differs by version, `--enable-log-requests` unset or `--disable-log-requests`; defaults UNVERIFIED), no prompt/completion persistence, Tunnel and host access logs without bodies, encrypted host disk. The policy's "we don't hold your conversations" line is generated from config and becomes conditional when this recipient is enabled.
  - Structured output uses `response_format: json_schema` where native support exists; otherwise the output is tool-emulated and zod-validated, with one `output_invalid` retry.
- **`fixture` (relay and device):** deterministic recorded streams for E2E (`LLM_MODE=fixture`). The production build and the production Worker refuse to start with it enabled.
- **`relay` (device):** POSTs the `RelayTurnRequest` envelope and decodes the Slowglass SSE union back into `ModelEvent`, zod-validating each frame. Unknown frame types are skipped, so older apps keep working against newer relays.
- **`ai-sdk-bridge` (device, post-v1):** wraps any AI SDK v7 `LanguageModel` (`apple()`, `android()`).
  - `probe()` makes one tiny real generation per app session, because availability flags proved unreliable.
  - Results map to `DeviceModelUnavailable` / `ContentFiltered` / `QuotaExhausted`.
  - Intended for narrow routes: `describe.preset`, `vision.classify`, `tag.note`. Each is flag-enabled after evals. In v1 these routes run on `relay:claude-haiku`.
- **`executorch-llm` / `llama-rn` (device, post-v1):** local or founder-fine-tuned LLM/VLMs; same port, own `adapter.json`, own PromptProfile and optional device persona card (§4.4).

### 4.4 Per-provider prompt formatting

- `companion-brain` emits a neutral **`PromptPlan`**: memory items with priority, size and sensitivity; open threads; the history window; the avoid list; the user turn.
- A versioned **`PromptProfile`** per model family turns the plan into a `ModelRequest`:
  - `claude-v1`: memory as tagged data in the user turn (never the system prompt); disclosure as a relay-rendered operator note.
  - `openai-compat-generic`: one system message; the chat template is applied by the host.
  - `hollis-ft-v1`: a short system prompt, because the persona is in the weights.
  - `on-device-compact`: a 4K budget and task prompts only.
- **Grounding and injection rendering (SPEC-023, every profile):**
  - **Data fences:** every item the user did not type (notes, ledger rows, cards, tool results, pasted/OCR/web text) goes inside `<data nonce=… src=… trust=…>` fences. The nonce is drawn per request (≥ 36 bits) and redrawn if it occurs in the content. Untrusted items inside replayed history stay fenced.
  - **Datamarking** of `untrusted` items. The mark character is chosen per tokenizer from a set measured to be single-token (token inflation ≤ 1.10).
  - **Markers, handles and slots:**
    - `⟦h⟧` citation markers and salted handles `<kind><n><salt>`, with kinds n, l, t, e, p, c, r and the new **m** (a user message of the current session). The salt is 2 characters, drawn per turn.
    - Ledger values appear only as slots `⟦<handle>.<field>⟧` for fields in `SLOT_FIELDS`.
  - **Strict mode:** where caps allow, `strict` turns use the JSON `StrictReply` schema (`sentences[{text, cites, kind}]`).
  - **House Rules:** rendered from the typed Temperament form in a `house_rules` block placed **after** the persona hard rules.
  - **Two new persona hard rules:** "point to crisis resources when there is any sign of risk" and "disagree plainly with a plan that could cause harm (restriction, purging, dose changes)" (SG-GRD-038).
- **Persona is a versioned artifact** (`packages/persona-artifacts/<version>/`, built into two outputs):
  - the full persona segments, bundled only into the relay (`relay/src/persona/<version>/`), selected by `personaVersion`. They are byte-identical for every user, so one cache entry serves the whole fleet, and a stolen client can't turn the relay into a general-purpose proxy (the relay also rejects device-supplied system text, §4.2);
  - a compact **device persona card**, shipped only for eval-locked device chain entries, or none for "persona-in-weights" profiles such as `hollis-ft-v1`. `apps/mobile` never imports `relay/**`.
- Profiles and persona versions are artifacts in the eval lock. Changing either is a "prompt change" under the Definition of Done.

### 4.5 Router, fallback executor, breaker

- **Config is data, and there is one route table.**
  - `packages/contracts/src/routes/routes.ts` (O-owned) holds every route. Each chain entry carries `locality: 'device' | 'relay'`. The device router resolves `device` entries itself and delegates `relay:*` entries to the relay provider, so a mixed chain ("local fine-tune first, relay fallback") has one home.
  - `relay/config/models.ts` is the relay model allowlist (`ModelKey → {provider, providerModelId, caps, recipient, enabled}`); `apps/mobile/src/config/device-models.ts` lists device models. Both are generated-registry consumers, not edited per adapter beyond one entry.
  - Route overrides (reorder or disable only) arrive in the signed static `/v1/config` JSON, cached in module scope; there is **no KV read per `/turn`**. Remote config can never add an unlocked pair.

```ts
// packages/contracts/src/routes/routes.ts (illustrative)
export const ROUTES = defineRoutes({
  'chat.everyday':  { chain: [relay('claude-haiku'), relay('claude-sonnet')], effort: 'low', maxOut: 2048, escalateOn: ['refusal', 'sensitivity:health'], degrade: 'letter-later', bodyCapKb: 256 },
  'chat.sitting':   { chain: [relay('claude-sonnet'), relay('claude-haiku')], maxOut: 2048, degrade: 'letter-later', warmupSonnetTurns: 15 },
  'chat.sensitive': { chain: [relay('claude-sonnet'), relay('claude-haiku')], maxOut: 2048, degrade: 'crisis-lines-authored', bucket: 'safety', allTiers: true },
  'chat.rehearsal': { chain: [relay('claude-sonnet'), relay('claude-haiku')], degrade: 'letter-later' },
  'chat.vision':    { chain: [relay('claude-haiku'), relay('claude-sonnet')], needs: ['input.image'], bodyCapKb: 4096, degrade: 'letter-later' },
  'safety.classify':{ chain: [relay('claude-haiku')], output: 'json', bucket: 'safety', internal: true },   // subrequest of /v1/turn only
  'extract.notes':  { chain: [relay('claude-haiku')], output: 'json', background: true, shedAt: 'R70' },
  'letter.sunday':  { chain: [relay('claude-sonnet'), relay('claude-haiku')], background: true, shedAt: 'L1|R70' },
  'proactive.draft':{ chain: [relay('claude-haiku')], output: 'json', background: true, shedAt: 'L1|R70' },
  'errand.research':{ chain: [relay('claude-sonnet')], needs: ['tools.serverTools.web_search'], jitConsent: 'ai.cloud.websearch' },
  'describe.preset':{ chain: [relay('claude-haiku')], output: 'json' },  // device entries added post-v1, gate ≥99% schema-valid
});
// R70 = SpendDO request-budget level (70% of the daily Worker request quota, Free plan only; §5.4)
```

- **The relay picks `chat.sensitive`, never the device.** A device request naming `chat.sensitive` without relay evidence is served and metered as `chat.everyday` (§5.3).
- **`resolveChain(route, req, deviceState, breakers, consent, pin)`** is a pure function. It filters by:
  1. Capabilities against `needs` and the request (image present; estimated tokens < `contextTokens − maxOut`).
  2. `recipient ∈ consent.recipients`. A fallback never reaches a vendor the user hasn't consented to.
  3. Data policy against sensitivity.
  4. Availability, foreground state and breaker state.
  5. The eval lock. Entries with no `guardProfile`, or with `locked`, are dropped (SPEC-023 SG-GPF-002).
  6. A per-install Same Friend pin.

  Cost is O(k·c) for k ≤ 5 entries.
  **Guard profile (SPEC-023 SG-GPF-003/008):** the Guard applies the strictest profile among the resolved entries to the whole turn (`standard` < `strict` < `locked`). A remote route override is accepted only if it tightens the profile.
  **CI property (SPEC-004/P4):** for every (tier, breaker level, route) with at least one consented recipient, `resolveChain()` returns ≥1 entry for every `chat.*` route. Probation limits the cost bucket, never the model family.
- **Sticky and escalate-only per session.** Caches and thinking blocks are scoped to a model, so fallback exists for availability, not for saving cost. Breaker levels apply only at session admission (§5.4); **property (SPEC-007/P2): a level change never changes `servedBy.modelKey` within a session except by escalation.**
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
3. **`evals/eval-lock.json`** holds entries `{route, modelKey, providerModelId, promptProfileVersion, personaVersion, evalRunId, scores, gitSha, date, guardProfile, preValidatorUmr, postValidatorUmr, guardSuiteRunId}` (the last four from SPEC-023 §6.1). The CI check `routes-locked` fails if any chain entry is unlocked.
4. **Rollout:** a flag at 5%, then 25%, then 100%, on new sessions only. Shadow traffic is impossible without storing content, so it isn't used.
5. **Persona-route swaps follow the Same Friend Pledge:** 14 days' notice, and the user may pin the old (model, profile) pair for 90 days. The pin is one more router filter.
6. **Anthropic capability descriptors are generated** from the Models API (`max_input_tokens`, `max_tokens`, `capabilities` [V-skill]) by `scripts/sync-anthropic-caps.ts`. CI fails on drift.

**"New adapter" checklist (the whole of "easy adapter"):**
1. `adapters/llm/<name>/` (~250–400 LOC) implementing `WireAdapter` or `ModelProvider`, plus an `adapter.json` naming its `providerKind`, runtime (`relay` | `device`) and the SDK packages it alone may import.
2. A caps descriptor and a `DataRecipient` per model (null for on-device).
3. Recorded goldens, with the conformance kit green.
4. A PromptProfile (new or reused) and, for device chat entries, a device persona card or "persona-in-weights".
5. A config entry with `enabled:false` and, for a new route mix, a chain entry with its `locality`.
6. An eval run and lock entry.
7. If the processor is new: the consent copy, the generated policy row and a privacy-inventory bump.
8. A flagged rollout. (A new **native** device adapter also needs a store build; it cannot ship by OTA.)

`scripts/gen-adapters.ts` reads every `adapter.json` and generates `adapters.manifest.ts` (the `ProviderKind` registry the composition roots import) **and** the dependency-cruiser and ESLint `no-restricted-imports` SDK rules, so no frozen file is edited per adapter. Generated rules today:
- `@anthropic-ai/sdk` → `relay/src/adapters/llm/anthropic/**` only.
- `openai` → `relay/src/adapters/llm/openai-compat/**` only.
- `ai`, `@ai-sdk/*`, `@react-native-ai/*`, `llama.rn`, `react-native-executorch` (LLM use) → their device adapter folder only; `react-native-executorch` also in `platform/embedder/**`.

**Acceptance test `adapter-swap.e2e`:** add a dummy `local-vlm` device adapter on `chat.everyday` behind a flag and assert that the git diff touches only `apps/mobile/src/platform/models/local-vlm/**`, config entries and `evals/eval-lock.json` (generated files excluded).

Semgrep blocks provider hostnames and `x-api-key` in `apps/mobile`.

### 4.7 Consent wiring (requirement 2 meets requirement 4)

- **Onboarding order:**
  1. Price.
  2. Age.
  3. AI disclosure plus the "may not suit some minors" notice.
  4. **Health-data consent:** separate and opt-in (WA MHMDA).
  5. **Cloud-AI consent:** generated from the enabled recipients (names Anthropic and Cloudflare, "up to 30 days, not used for training"), with an equal-weight "Keep everything on this phone".
  6. **Health context for Hollis:** its own step with two equal-weight choices, "Bring my shot log, check-ins and health notes" / "Just my messages", per-category toggles behind "Choose individually", and plain copy on what Hollis can't do without them. A just-in-time seal card is offered after a turn in which the user mentions a shot or symptom while the category is off.
  7. Just-in-time consents for notifications, images, web search (errands), diagnostics and backup.
- **Ledger:** the `consent_event` table and `Purpose`/`ConsentKey`/`ConsentToken` types from the privacy spec §6.1–6.2 (canonical), append-only, `at` as INTEGER epoch ms. Any change in recipient, retention or location means asking again.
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
This table is the frozen `RelayRoutes` contract (`packages/contracts/src/relay/routes.ts`); the privacy spec and policy use these names.

| Endpoint | Auth | Purpose | DO calls | Notes |
|---|---|---|---|---|
| `GET /v1/challenge` | none; zone WAF rate rule + RL binding per IP | Stateless challenge `b64url(ts‖rand‖HMAC)`, 5 min | 0 | Identifier-free; fetched at S2 |
| `POST /v1/register` | App Attest attestation (iOS) / Play Integrity token (Android) | Creates `InstallDO(id = SHA-256(pubKey))`; returns install ID + 24 h HMAC session token `{iid, exp, tier}` | 1 (+1 SpendDO counter for probation) | Unattestable → probation tier, never refused; global daily cap on new probation registrations |
| `POST /v1/refresh` | iOS assertion (local, no Apple call) / daily Play Integrity | New session token; entitlement lookup (RevenueCat read-only key, cached 24 h); HouseholdDO membership; DeviceCheck/preview state | 1–2 | |
| `POST /v1/turn` | session token (+ iOS assertion per request; ECDSA verify 0.08 ms) | One model step: admission (or lease check) → relay L0 → persona inject → encode → upstream + L2 subrequest → normalized SSE (`meta|mood|delta|tool_call|ckpt|safety|replace|quota|usage|done|error`, plus `: hb` heartbeat comment lines after 10 s of silence; `safety` may carry `outputLabels`) | 1 (`admit`) on a turn's first step; 0 with a valid lease; +1 only for a retried step ≥ 2 (`attempt > 1`, duplicate check) | Body cap per route (256 KB text, 4 MB image routes); roles other than `user`/`assistant` rejected; route allowlist; `maxOut` cap; no raw model IDs |
| `POST /v1/embed` | session token | Hosted `EmbeddingProvider` fallback only (off by default) | 1 | Only if no on-device embedder passes the memory eval |
| `POST /v1/reports` | session token **or** anonymous one-shot proof | Store a user-previewed report in `ReportDO`; returns a 128-bit receipt code | 1 | No install ID stored; 90-day alarm purge |
| `POST /v1/reports/delete` | receipt code **in the body** (never in the URL) | User withdraws their report | 1 | |
| `POST /v1/tally` | anonymous one-shot proof (iOS DeviceCheck token; Android Play Integrity standard request with `requestHash = sha256(body)`), verified then discarded | `{day, count}` crisis-referral count by US state (from `cf` edge data; IP never stored); `count ≤ 20` per submission, one submission per day | batched | SB 243 / WA HB 2225 reporting; figures labelled "device-reported" |
| `POST /v1/forget-device` | session token | Deletes InstallDO and the HouseholdDO slot; RevenueCat customer delete with a separate delete-scoped key (if Erase everything) | 1–2 | |
| `GET /v1/config` | none | Signed static JSON: `min_supported_version`, kill switches, route overrides, persona notices | 0 (static asset, Worker not run) | Static-asset requests are free and unlimited [V https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/] |
| `GET /v1/health` | none | Liveness and the app's only reachability probe (SPEC-025 SG-NET-037) | 0 | Static asset with a fixed body token (`HEALTH_BODY`, e.g. `{"sg":"ok","v":1}`, nothing install-specific). Free and unlimited, so probes never count toward the 100k/day Free limit. The app probes with a direct `fetch` plus an exact-body check (a portal's 200 HTML fails). NetInfo is configured with `reachabilityShouldRun: () => false`, so it never probes and never contacts Google |
| `/legal/*`, `/privacy`, `/health-data-policy`, `/crisis-protocol`, `/support`, `/data-rights` | none | Static legal site (`apps/web` build) | 0 | Static assets; replaces GitHub Pages (needs Pro on private repos [V]) |

There is **no public `/v1/classify`**: the L2 classifier runs as a subrequest inside the `/v1/turn` invocation (Workers Free allows 50 subrequests per request [V https://developers.cloudflare.com/workers/platform/limits/]) on the last user message only, capped at about 8k chars, and its verdict streams as the `safety` frame. The `workers.dev` route is disabled in production; all traffic enters through the custom-domain zone.

The device sends `RelayTurnRequest = {route, personaVersion, sessionId, sessionStartedAt, messages, userBlock, operatorNotes?, continuation?, clientTurnId (UUIDv7), step, lease?, prevReceipt?, recipients}`. `sessionId` and `sessionStartedAt` are HMAC-bound into the lease and the session-admission record. The relay resolves the route to a model chain. The request also carries `attempt` (1–3) for pre-first-byte retries of the same step.

**Idempotency (SPEC-025 SG-NET-032; resolves the earlier conflict with the §5.3 "0 DO calls" lease rule):**
- The InstallDO keeps an 8-slot ring of `(turnId, step)`.
- A step-1 duplicate is caught inside the existing `admit` DO call.
- A later step (≥ 2) is checked only when the request carries `attempt > 1`, which costs one InstallDO call per retry. Steps ≥ 2 on the happy path still make 0 DO calls.
- A duplicate replays nothing. It returns `error{StreamDropped, seq: 0, chars: 0, ck0}`, carrying that step's initial checkpoint, instead of `InvalidRequest(duplicate)`. The device then continues with empty text as a normal billed step.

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
- **Client module:** `@expo/app-integrity` ("Included in Expo Go" per the current docs). On Android it exposes `prepareIntegrityTokenProviderAsync(cloudProjectNumber)` and `requestIntegrityCheckAsync(requestHash)` (Play Integrity **Standard** requests, which bind a `requestHash` to each request), plus `generateHardwareAttestedKeyAsync` and `getAttestationCertificateChainAsync` for Keystore key attestation [V https://docs.expo.dev/versions/latest/sdk/app-integrity/, read 2026-12-06]. We keep the daily-refresh design because Standard requests also count against the 10k/day default quota (UNVERIFIED that the quotas are shared), using `requestHash = SHA-256(iid‖challenge)`. Keystore key attestation (no Play quota) is the post-v1 option for per-request signing on Android. Whether the module exposes iOS DeviceCheck `generateToken` (needed for the anonymous one-shot proof) is UNVERIFIED; if not, a ~30-line local module lands before the native freeze.
- **Latency (first Sitting reply):** nothing identifying is sent before S4 (privacy D8), but everything content-free is prepared in advance: the key is generated locally and the challenge fetched at S2, and the Play Integrity token provider is warmed. `/v1/register` fires the instant S4 is granted, in parallel with the consent-to-Sitting animation. Budget: first Sitting reply TTFT p95 < 2 s.
- **CPU risk:** attestation verification runs once per install and may exceed 10 ms on a cold Free isolate (UNVERIFIED; spike 4). Options: rely on the plan's documented "occasional overrun" tolerance, move verification into a DO (30 s CPU limit [V]), or Workers Paid. The relay L0 automaton is **prebuilt at deploy time** and shipped as serialized CSR typed arrays loaded with zero-copy views, so it adds no build cost to a cold request.
- **Probation tier:** for devices that fail attestation or are unsupported (old phones, emulators, sideloads), and every new install's first 24 h. It gets a smaller cost bucket and its own spend pool (§5.4), but **the same model family**: Sonnet routes stay available (with the fixed Sitting allowance), `chat.sensitive` is allowed in every tier, and the full offline app and crisis card always work. Real users are never locked out. Build #1 (closed test) runs everyone as probation without attestation; real attestation arrives in build #2.

### 5.3 Rate limiting (algorithms and numbers; normative for SPEC-006)

**Vocabulary.** A *session* starts at the first message after ≥30 min of inactivity (the privacy spec's definition). A *turn* is one user message and Hollis's whole reply, which may take several model *steps* (tool loop). Limits are checked at **session admission** and, for probation only, at each turn's first step; never per step and never mid-stream.

**Admission on a turn's first step (`POST /v1/turn` without a lease):**
1. HMAC token verify, O(1). Body cap per route (256 KB text routes, 4 MB routes whose chain has `input.image`; the Free zone itself allows 100 MB bodies [V https://developers.cloudflare.com/workers/platform/limits/]). zod entry parse; roles other than `user`/`assistant` → `InvalidRequest`.
2. Relay L0 on the last user message (prebuilt automaton, O(n)). This is crisis **evidence**.
3. `InstallDO.admit({sessionId, sessionStartedAt, turnId, est, maxSteps, prevReceipt, crisisEvidence})`. This is **the only DO request** of the turn, and it writes **one row** (§5.7).
4. Route policy and `resolveChain()`; then stream. The L2 classifier runs as a parallel subrequest.

There is no separate request-rate GCRA in v1. The Workers Rate Limiting binding is kept only on `/register` and `/challenge` as a best-effort pre-filter behind the zone WAF rule (binding enforcement on Free is UNVERIFIED).

**Later steps of the same turn ride a lease.** `admit` reserves for the whole loop, `est × maxSteps` capped at `cfg.lease.capMicros`, and the relay returns `lease = HMAC(k, {iid, turnId, sessionId, stepsLeft, exp = now + 120 s})` in the `meta` frame. Steps 2..n carry `{turnId, step, lease}` and skip the DO, the bucket and the breaker: **0 DO calls**. Each step's response carries the next lease (`stepsLeft − 1`). Dedupe is on `(turnId, step)`, not on `turnId`. For steps ≥ 2 the duplicate check runs only on a retried request (`attempt > 1`, one InstallDO call per retry; §5.1), so the happy path keeps 0 DO calls. A continuation sent after the lease has expired goes through normal admission (session grace applies). A replayed step is never free: per-step actual cost is settled against the reservation (below), so replays drain the replayer's own bucket.

**Abuse bucket (cost-denominated, continuous refill, debt allowed; the GCRA equivalent):**

```
state (one row per install): { tokens, ts, ink, inkTs, safety, safetyTs, safetyCount, seqBitmap: uint64, lastSeq,
                               ring<(turnId,step)>[8], session{id, admittedAt, lastTurnAt, graceTurns}, crisisUntil, lastSeen }
refill(b, now):  b.tokens = min(CAP, b.tokens + (now − b.ts)·RATE); b.ts = now                      // O(1)
admit(req, now):
  applyReceipt(req.prevReceipt)          // FIRST: refunds land before any check (SPEC-006/P6)
  refill(all buckets, now)
  if crisisEvidence(req, now):           // relay L0 hit, or crisisUntil > now (set by relay L0/L2, 72 h TTL)
       → route chat.sensitive; debit SAFETY bucket (never the normal one); never refuse (see crisis rules)
  newSession = req.sessionId ≠ session.id ∨ now − session.lastTurnAt ≥ 30 min
  if newSession:
       if tier ≠ member ∧ ink ≤ 0  → soft landing (ink card + 988/741741 line), retryAfterMs = −ink/INK_RATE
       if tokens ≤ 0               → soft landing, retryAfterMs = −tokens/RATE
       breaker level and tier pool are read HERE only (§5.4); session = {id, admittedAt: now, graceTurns: 0}
  else (running session):            // no quota refusal inside an admitted session
       if ink ≤ 0: graceTurns += 1; if graceTurns ≥ GRACE_TURNS(8) → wind down (below)
       if tier = probation ∧ tokens ≤ −CAP → soft landing at this turn boundary   // abuse floor; ≈10× heavy use
  tokens −= estLoop; if tier ≠ member: ink −= estLoop       // may go NEGATIVE: debt, repaid by refill
  push (turnId, 1) to ring; session.lastTurnAt = now; lastSeen = now
applyReceipt(r): if HMAC ok ∧ now − r.ts < 24 h ∧ r.seq unseen in seqBitmap window (64):
                 tokens = min(CAP, tokens + r.est − r.actual); mark r.seq      // refunds only; capped at CAP
```

- **Session grace (C2).** The ink meter and, for attested installs, the abuse bucket are checked only when a session starts. When the ink meter crosses zero inside a session, the relay injects the `session_wind_down` operator note so Hollis winds down naturally over the next 1–2 replies; the session may continue in debt until it idles 30 min or uses `GRACE_TURNS` (8) further turns. The debt is repaid from the next refill. **Property SPEC-006/P7 (model-based):** no `quota` refusal is ever returned for turn k > 1 of an admitted session within the grace.
- **Estimator (uses the capability descriptor's `price`):** `estIn = stablePrefixTokens·cacheReadPrice + tailTokens·inPrice + Σ_images (w·h/750)·inPrice`; `estOut = maxOut·outPrice`; `estLoop = min(cfg.lease.capMicros, (estIn + estOut)·maxSteps)`. Stable-prefix tokens are the persona and per-user block that are replayed from cache; images are priced by pixels, never by base64 bytes.
- **Receipts and settlement.** At `done` the relay emits `quota{receipt = HMAC(k,{iid, turnId, seq, est, actual, ts})}` with a per-install monotonic `seq`; the device sends it with its **next** request. Receipts carry **refunds only** (`actual ≤ est`). Whenever `actual > est` (auto-continuation on the next chain entry, Haiku→Sonnet refusal escalation, a `max_tokens` continuation, a replayed lease step), **or** the stream ends without a delivered receipt (client disconnect, backgrounding), the relay settles the actual cost itself with one DO call in `ctx.waitUntil()`, which may run up to 30 s after the response or disconnect [V https://developers.cloudflare.com/workers/platform/limits/]. These are rare paths, so the happy path stays at 1 DO call and 1 row write per turn. A client that withholds receipts only loses its own refunds; it can never skip a debit, and a receipt can never be replayed (seq window + 24 h `ts` check + balance capped at CAP).
- **Signed receipts** keep the ink-well visible to the user without an extra request.

| Tier | CAP (burst) | RATE | ≈ Haiku warm turns/day | ≈ Sonnet turns/day | Sonnet routes |
|---|---|---|---|---|---|
| Member (attested, in the household set) | $0.30 | $0.30/day | ~900 | ~50 | yes |
| Free / 7-day preview (attested) | $0.10 | $0.10/day | ~300 | ~17 | yes |
| Probation (unattested; and every new install's first 24 h warm-up) | $0.03 | $0.03/day | ~90 | ~5, **plus a fixed 15-turn Sonnet allowance for `chat.sitting` in the first 24 h** | yes (same model family) |
| Safety bucket (every tier, relay-evidenced crisis turns + L2 classifier) | $1.00 | $1.00/day | — | ~60 | yes; Haiku with the crisis persona when empty |

- These numbers are abuse limits, set about 10× above heavy real use (heavy user ≈ $1.82/month on Haiku [relay-scale §8]). They are config, tuned by data.
- **Product meter (Free tier "ink-well"):** a second bucket of the same shape in the same row, with a continuous weekly refill, so a rough nausea day can draw ahead. The defaults `INK_RATE`/`INK_CAP` are a **founder/product decision** (proposal: about 12 everyday turns/day sustained, cap 40). It is visible, checked at session start only, and its soft landing ("the ink is drying; Hollis can write again at 7:40") appears only **between** sessions, always with the plain 988/741741 line.
- **Crisis rules (relay-decided; SG-CRS-006):**
  1. The exemption is granted only on the relay's own evidence: its L0 copy fires on the current user message, or the InstallDO `crisisUntil` flag (set only by the relay when its L0 or the L2 label flags a turn; 72 h TTL) is live. A device request that says `route: chat.sensitive` or `sensitivity: 'crisis'` without that evidence is admitted and **metered as `chat.everyday`**.
  2. Exempt turns debit the safety bucket, never the normal bucket or the ink meter, and are **never refused**. When the safety bucket is empty they are served by Haiku with the crisis persona. Beyond a hard daily count (`SAFETY_MAX_TURNS`, default 200) the relay answers with the authored crisis lines and the crisis card, which is still a reply, not an error. L3 never switches the safety bucket off.
  3. **Property SPEC-006/P4:** for any client-supplied route and sensitivity, exempt spend per install per day ≤ `SAFETY_CAP + SAFETY_MAX_TURNS × haikuTurnMax`, and an exempt turn never changes the normal balance.
  4. **The device never withholds a safety turn from the relay (SPEC-025 SG-NET-043, P20).** The device never holds a turn with `priority: 'safety'` (L0-flagged) for dozing, quota or Letters mode, and never keeps it behind the chat-lane pause. Such a turn always reaches the relay as soon as reach allows, so the relay can grant the exemption from its own evidence. Only `consent-needed` and `update-required` holds still apply.
- **The 7-day preview** is keyed to first registration. Reinstall resets are blocked with the iOS DeviceCheck 2-bit state plus a Keychain/Block Store marker.
- **Household sharing:** Member is granted only to attested installs present in `HouseholdDO(HMAC(household_id))`, which holds at most `HOUSEHOLD_MAX` (3) install IDs; the newest evicts the oldest (the evicted phone shows "Hollis has moved"). Probation installs never get Member. The RevenueCat key in the Worker is **read-only** (entitlement checks); a separate key scoped to customer delete is used only by `/v1/forget-device`. Both are recorded in ADR-0011.
- **Properties (SPEC-006):** P1 a turn admitted is never cut (no limiter is consulted mid-stream: structural check); P2 (model-based: admit, receipt, replayed receipt after ring eviction, withheld debit, lease replay, time advance) a refund is never applied twice and a debit is never skipped; P4 crisis bound above; **P5 no request carrying a valid lease is ever refused for quota or breaker reasons**; P6 `prevReceipt` is applied before the `tokens ≤ 0` check; P7 session grace above; P8 a Workers-runtime test asserts `rowsWritten == 1` per admitted turn.

### 5.4 Global cost circuit breaker

- **Accounting:** each isolate accumulates `costMicros` **by tier** and its Worker request count. It flushes to `SpendDO(<UTC date>)` when the spend reaches $0.05 or 60 s pass with unflushed data, which is about one flush per 150 Haiku turns. The flush response returns the day's totals and levels, and the isolate caches them. Eviction loses at most about 60 s of accounting.
- **Per-tier pools.** SpendDO keeps `spendByTier`. Probation has its own sub-budget (`PROBATION_SHARE`, default 5% of `DAILY_BUDGET`): when it is exhausted only **new probation sessions** are shed to Letters mode plus letter-later (crisis unaffected). Member and Free levels are computed on attested spend only, so a farm of unattested installs cannot push paying users into L2/L3. SpendDO also caps new probation registrations per day (`PROBATION_REG_MAX`, config).
- **Request-budget level (Workers Free only).** At 70% of the daily Worker request quota (`R70`), routes marked `shedAt: R70` (`extract.notes`, `proactive.draft`, `letter.sunday`) are deferred through the outbox, so interactive turns keep their headroom until the 00:00 UTC reset. This disappears on Workers Paid.
- **Levels** (relative to config `DAILY_BUDGET`; hysteresis: step down only after **15 min** below threshold − 10 points). **Every level applies at session admission only;** a running session keeps its model until it ends (C2).

| Level | Trigger | New sessions | Running sessions |
|---|---|---|---|
| L0 | <70% | Normal | — |
| L1 | ≥70% | Non-safety Sonnet routes start on Haiku; `letter.sunday`/`proactive.draft` deferred; `maxOut` −25% | Keep their model; `maxOut` −25% only |
| L2 | ≥100% | Members on Haiku; Free/probation get the in-character "Hollis is dozing in the sun; back at 7:00" card **with the plain 988/741741 line**, plus the outbox (letter later) | Keep their model within the session grace; wind-down note |
| L3 | ≥150%, or upstream `enforced_spend_limit_reached` | Hosted generation off except safety-bucket turns; app runs offline features and Letters mode; crisis card always available (bundled) | Finish the current turn; wind-down note; then Letters mode |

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
| Error event after first byte | **Auto-continuation (normative for SPEC-004/005):** the relay keeps the text it has already emitted (request memory only), re-encodes with `continuation`, and continues on the next chain entry inside the same SSE response (`meta{servedBy}` frame, **no `replace`**). If that also fails: `error{StreamDropped}`; the device keeps the Guard-released text plus `raw_tail` up to the last `ckpt`, and the outbox **automatically** sends the checkpoint-signed continuation (no button; the user sees "Hollis is gathering his thoughts"). Conformance golden: mid-stream 529 → seamless continuation, no replace frame. **Checkpoints (SPEC-025 §6.1)** replace the `contSig` that came only in the `error` or `done` frame, so a client-side drop with no terminal frame can still continue. On a continuation the relay verifies the hash chain and HMAC over `raw_tail` (expired or tampered → `InvalidRequest`), checks the `withheld` ranges and renders each as "[a line was set aside]" in the escaped quote block. It then runs output L0 over the verified earlier text and sends any `replace` before the first new delta (SG-NET-048). A continuation sent after the lease expires goes through normal admission. Heartbeat: a `: hb` comment after every 10 s of silence |
| `stop_reason: refusal` | Sonnet 5.5: server-side `fallbacks:'default'`. Haiku 5.5 (no server fallback [V-skill]): emit `replace`, escalate the session to Sonnet; still refused → graceful in-character decline + safety router. `replace` is used only here and for the output-side safety check (§3 Crisis row) |
| `stop_reason: max_tokens` | One continuation turn (C2) |

- A per-upstream breaker skips a failing upstream for 30 s, which prevents thundering retries during an incident.
- Client disconnect aborts the upstream; the relay then settles actual cost in `ctx.waitUntil()` (§5.3). Whether Anthropic bills only the tokens generated before the abort is UNVERIFIED; we assume yes.
- The relay wraps the top-level `fetch` handler in one try/catch that maps any throw to `{kind, code}`, never re-throws and never logs `.message`; a `SyntaxError` from parsing maps to `OutputInvalid` with paths only.

### 5.6 Prompt caching when context is assembled on the device

Order: tools (fixed, sorted), then `system` = relay persona prefix (**breakpoint 1, 1 h**, shared by the fleet), then the first user message = per-user stable block (Field Notes snapshot, Temperament, House Rules; rendered with sorted keys and stable IDs; **breakpoint 2, 5 m**), then prior turns replayed byte-identically from the local DB (in guarded form, below), then the new turn (user text + tagged working-set memory + avoid list; automatic 5 m breakpoint). Volatile values such as the local time go after the last breakpoint.

- **Guarded history (SPEC-023 SG-GRD-031):** prior assistant turns are replayed only in guarded form, and that form is what is stored, byte for byte:
  - `⟦…⟧` markers become inert `{row:<table>/<id>}` references that the marker parser never accepts as handles;
  - withheld sentences become their swap line or are omitted;
  - struck sentences are prefixed `[retracted]`;
  - untrusted items stay fenced.

  History written before SPEC-023 ships needs a one-time rewrite to this form before any replay.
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
  - **SPEC-025/023 additions (UNVERIFIED until benched):**
    - **BENCH-RELAY-CKPT:** checkpoint hash chain ≤ 0.5 ms CPU per turn (n ≤ 12,000 chars). On breach, checkpoint every 400 chars instead of 200.
    - **BENCH-RELAY-CKPT-VERIFY:** continuation verify, including the withheld-range check and output L0 over the earlier text, ≤ 0.8 ms. On breach, lower the cap to 8k chars (F9).
    - **Duplicate-check DO cost:** 0 extra DO requests on the happy path; +1 InstallDO request per retried step ≥ 2 (expected < 2% of steps, UNVERIFIED; counter `do.dup_check`). If retries exceed 5% of steps, carry the dedupe in the lease.
    - **Output L2 labels:** about +30 output tokens per turn on the existing output L2 call; ≤ 3 s added wait before `done` (cap), p95 target ≤ 1.5 s.
- **Capacity on Free (recounted):**
  - Worker requests per DAU ≈ `T·(1 + r) + E + P + F + C`, with T chat turns, r average extra tool steps per turn (0.5 assumed), E extraction calls (~1.5), P proactive/letter drafts (~1), F token refresh (1), C continuations (~0.2). L2 classify is a subrequest, config and legal pages are static assets, so they add nothing. At T = 5 / 10 / 20 that is ≈ 11.5 / 19 / 34 requests, so the 100k/day limit [V] supports **≈ 8.7k / 5.3k / 2.9k DAU**. Plan for ~3k.
  - DO limits (100k requests and 100k rows written per day [V]) bind at about the same point: one `admit` per turn's first step plus extraction/draft admits, each exactly **one row write** (single-row state; the 35-day inactivity alarm is set once at registration and re-armed only when it fires, because each `setAlarm()` is billed as a row written and alarm invocations count as requests [V https://developers.cloudflare.com/durable-objects/platform/pricing/]).
  - The free quota resets at 00:00 UTC, which lands in the US evening peak, and overruns fail hard (Error 1027) for every user [V]. Until Workers Paid is approved, the `R70` request-budget level sheds background routes, the relay is set to fail closed, and the app treats 1027 as `unavailable`: offline features plus the letter-later outbox, with the plain 988/741741 line.
  - **Unauthenticated flood.** On `*.workers.dev` there is no zone WAF, so ~100k anonymous requests would take the fleet down for the day. Production therefore runs on a custom domain with `workers.dev` disabled; the Free zone's single rate-limiting rule (path match, per-IP counting, 10 s window [V https://developers.cloudflare.com/waf/rate-limiting-rules/]) covers `/v1/challenge|register|tally`, WAF custom rules block non-app paths and methods (Free custom-rule count UNVERIFIED), and blocked requests never invoke the Worker. Workers Paid turns any remaining flood into a bounded cost (≈$0.30 per million requests) instead of an outage.
- **Privacy:**
  - At rest the relay holds only InstallDO (pubKey, counters, buckets, tier, timestamps), HouseholdDO (≤3 install IDs per household HMAC), SpendDO (daily totals), TallyDO (state counts) and ReportDO (user-submitted reports).
  - Logs carry only route, model, status, ttfbMs, cpuMs, token counts, cost, breaker level and a hashed iid prefix.
  - **Privacy inventory row (reachability probe, SPEC-025 §8/§9):** the app checks the connection only against the relay's static `/v1/health` asset. Cloudflare sees the IP and time, as for any relay call, with no body and no identifier. **No Google probe is sent:** NetInfo's checker is gated off, so its default `clients3.google.com/generate_204` is never used. The Android OS "validated" flag comes from the operating system's own check and is read only as a hint (`portal-suspect`). Privacy Centre copy: "Slowglass checks the connection with its own server only."
  - Workers Logs are on by default for new Workers with `head_sampling_rate` 1, and invocation logs carry request and response details [V https://developers.cloudflare.com/workers/observability/logs/workers-logs/]. `relay/wrangler.jsonc` therefore sets `observability.logs.invocation_logs: false` and `head_sampling_rate: 0.1`. No credential ever travels in a URL (report receipts go in a POST body). The privacy canary tails Workers Logs during an E2E run that forces a parse failure.
  - The InstallDO self-deletes via an alarm after `relay.installRetentionDays` (**35**) days of inactivity. The constant lives in `privacy/inventory.yaml`; the alarm and the policy row are generated from it and checked equal by `store-check` (SG-POL-003).

### 5.8 Is load balancing needed? No.

- **Client → relay:** Cloudflare anycast routes each request to a nearby location, and Workers create isolates on demand ("no general limit on requests per second" [V]). There are no servers to balance.
- **Relay → Anthropic:** a single global endpoint that balances its own load. Splitting traffic across workspaces would halve cache hits, so it is not done.
- **State:** one DO per install (about 1,000 rps soft limit per object, unlimited objects [V]). SpendDO gets about one flush per isolate-minute, so there is no hot single point.
- **The only "balancing" we own:**
  1. The model fallback chain.
  2. Weighted, health-checked selection among the founder's self-hosted GPU replicas inside the relay (breaker: open after 3 consecutive failures, half-open after 30 s), reached through a free Cloudflare Tunnel with a relay-only bearer secret. The `self-hosted-hollis` recipient rules in §4.3 apply.

  Cloudflare's paid Load Balancing product is not needed.

---

## 6. (e) On-device data model, encryption and keys

### 6.1 Driver and ports

- **Default:** `expo-sqlite` 58.0.18 with `useSQLCipher: true` and `enableFTS: true`, plus Drizzle 0.45.x (pinned stable), all behind a `SqlDriver` port [V package inspection, local-storage §1].
- **Swap adapter (v1.1 option, not installed in v1):** `op-sqlite` 19.0.7. It has SQLCipher 4.19 and sqlite-vec, but clashes with `expo-updates` on iOS unless `useThirdPartySQLitePod` is set, and it is a native module that cannot ship after the Dec 14 native freeze.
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
| **Backup key BK** | random 32 B | iOS: iCloud Keychain (`kSecAttrSynchronizable`, E2E encrypted [V]); Android: Block Store (`shouldBackupToCloud` only if E2E available); also wrapped by the Spare Key in every `.sgk` header | Wraps per-snapshot content keys | Erase everything destroys the local BK and the escrowed copies we can reach, and writes an `erased` tombstone. **Not** every leftover snapshot becomes unreadable: a Keepsake saved elsewhere still opens with the Spare Key, and an OS cloud-backup copy may survive until the next device backup. "Retire my Spare Key" rotates BK so the old card can't open new snapshots |
| **Snapshot content key** | fresh per snapshot | wrapped by BK in the `.sgk` header | AES-256-GCM, 1 MiB chunks, nonce bound to chunk index + last-chunk flag | n/a |
| **Spare Key** | 128-bit shown as 7×4 base32 groups + check, QR card | Only with the user (printed) | Wraps BK for cross-platform restore | User |
| **household_id** | UUIDv4 | With BK escrow + inside backups | RevenueCat app user ID; never logged | Erase everything |

- **Why `AFTER_FIRST_UNLOCK`:** background tasks (letter drafting, the planner, retention) must open the DB while the phone is locked. `THIS_DEVICE_ONLY` keeps the DEK out of iCloud Keychain and device backups [V].
- **Biometrics are an optional app-lock screen** (`expo-local-authentication`), never a binding on the DEK. Keys bound to biometrics are invalidated when the user adds a fingerprint [V], which would lose the data permanently.
- **iOS reinstall:** Keychain items survive uninstall [V]. If the DEK exists but the DB doesn't, treat it as a reinstall and replace the key. If the DB exists but the key is missing, show "Restore from backup / Start fresh", and never auto-delete.
- **iOS file protection:** class C (the default) plus SQLCipher. Class A would break background work and risk torn writes. The DB file is set `isExcludedFromBackup` (Apple 5.1.3(ii)).
- **The widget never touches the DB.** It reads a tiny snapshot in the App Group: pose, ring count, weekday, a note-waiting flag, and no health text.
- **Android (opt-in backup, privacy spec D5 / SG-BAK-004):**
  - `allowBackup=true` with include-only `dataExtractionRules` covering `files/backup/` in both cloud-backup and device-transfer; SecureStore prefs are excluded explicitly; `disableIfNoEncryptionCapabilities=true`.
  - The app writes `latest.sgk` into `files/backup/` **only while `backup.os` is granted**; otherwise the folder is empty. On withdrawal or Erase it deletes the file, writes the `erased` tombstone, and calls `BackupManager.dataChanged()`.
  - Store-check test: on a fresh install with no consent, the backup folder is empty and `bmgr backupnow` yields no app data.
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

**Additive columns and tables from SPEC-023 / SPEC-025** (forward-only, OTA-safe; full DDL in SPEC-025 §6.1 and SPEC-023 §14):
- `turn_context.sentence_receipts` (JSON, `schema_ver`): per sentence, its index and `rowRefs[]`. Persisted in the same transaction as the checkpoint write that covers it (SG-GRD-024).
- `message`:
  - `corrections` (index, rule, lineId);
  - `parts_json` (user letters: ordered `typed`/`pasted` parts);
  - `raw_tail`: encrypted P2, the relay-emitted text up to the last cut. Excluded from Keepsake, export and copy; never displayed; nulled when the turn completes or its checkpoint expires;
  - `ckpt_seq`, `ckpt_cuts`, `ckpt_ck`, `ckpt_exp`, `written_at`.
- `outbox` gains `conversation_id`, `client_turn_id`, `step`, `turn_state`, `state_json`, `priority` (`normal`|`safety`) and `written_at_min`, with the index `(lane, priority, state, next_at)`.
- New table `outbox_lane(lane PK, paused_until, pause_k)`: the chat-lane pause, which replaces the separate device relay breaker.
- New table `draft(conversation_id PK, parts_json, updated_at, rev)`.
- New FTS5 virtual table `fts_shelf` (Reference Shelf lookup).
- `field_note.provenance` (`typed`|`pasted`|`ocr`|`tool`), if SPEC-010 doesn't already add it.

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
  - **Ports:** `BackupTarget` adapters (`keepsake-file`, `android-autobackup`, `local-mirror`; later `icloud-drive` behind a flag, `gdrive-appdata` in v1.1) and `KeyEscrow` adapters (`icloud-keychain`, `block-store`, `none`). iCloud Keychain sync and Block Store need one small local Expo module (W2). **Native-freeze rule:** the module lands in W2-S1 (Dec 9) with a go/no-go on Dec 12. If it is not green, escrow is deferred to v1.1, `KeyEscrow = none`, and restore on a new phone needs the Spare Key (founder-visible UX regression, recorded in the parity table).
  - **Restore guard:** restore refuses any snapshot older than a present `erased` tombstone.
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
  - One `AppError` union (STANDARDS §4.2: `validation | storage | network | provider | platform | consent | safety | domain | cancelled`), each with a closed list of codes. Provider streams emit `ProviderError` (with `StreamDropped`), `ConsentError` or `CancelledError`.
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
  3. `dependency-cruiser` in CI: `no-circular`, `apps/mobile` may not import `relay/**` (including `relay/src/persona`), `core` stays pure, SDK rules generated from `adapter.json` manifests, and non-test files may not import `@slowglass/core/testing`. `features → @slowglass/companion-brain` is allowed (the brain runs on the device).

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
| Vector search | `Int8Array` vectors + 1-bit sign prefilter (XOR + popcount) over **eligible rows only**, bounded heap k′=80, exact int8 rescore with flag re-check; swap-remove delete | O(N·d/32 + N log k′ + k′·d) | ~437 B/vector (4.4 MB @10k) | ≤25 ms @10k (spike S-1, run in M0); if it fails after the freeze: lower N cap, else FTS-only (SG-MEM-004) |
| Send-time delta retrieval | FTS5 bm25 top 20 + entity aliases on the new message; vector query only if the embedder is warm; RRF with the warm set | O(Σ postings + m log k) | O(m) | ≤10 ms (FTS); vector ≤60 ms cap |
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
| Relay admission | HMAC verify + relay L0 + 1 DO `admit` per turn (single row, buckets O(1), seq window 64, ring K=8); lease steps 0 DO calls | O(1) + O(n) L0 | O(1)/install | ≤1 ms CPU + L0 ≤1 ms |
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
| OTA | **EAS Update Free in v1**; self-hosted Expo Updates on Worker + R2 only when MAU nears 1k | EAS Free: 1,000 MAU, no overage | $0 (fallback Codemagic Patch, free ≤100k MAU [V3]) |
| CI | GitHub Actions Free ($12 included compute: ubuntu-slim ≈6,000 min, Linux ≈2,000 min, macOS ≈190 min) + self-hosted Windows runner (free) + Codemagic for iOS E2E | rulesets/branch protection/Pages/CodeQL need Pro on private repos | $0 |
| Merge policy without Pro | Claude Code hook blocks push to `main`/force-push/merge until checks pass (`pnpm ship`); lefthook pre-push; post-push audit workflow opens an issue + revert PR | — | $0 |
| E2E | Maestro CLI locally; Android in Actions with KVM; iOS on Codemagic (spike) | Maestro Cloud $250/device/mo | $0 |
| Relay | Cloudflare Workers Free + SQLite Durable Objects (Workers Paid at public launch, pending approval) | 100k req/day (Error 1027 until 00:00 UTC), 10 ms CPU/req, 50 subrequests/req, DO 100k req + 100k rows written/day | $0 to ~3k DAU (§5.7); then $5/mo |
| Legal site, config, kill switches | Static assets on the Worker | static requests free | $0 |
| Server DB | none (local-first); DO SQLite for relay state | — | $0 |
| Crash reports | Sentry Developer, opt-in, scrubbed in JS **and** native layers (JS `beforeSend` does not filter native events [V https://docs.sentry.io/platforms/react-native/configuration/filtering/]) | 1 user, 5k errors, 30-day lookback (UNVERIFIED) | $0 |
| Analytics | None in v1 (PostHog Free opt-in later if needed) | 1M events | $0 |
| Purchases | RevenueCat behind an `EntitlementsPort` | free < $2.5k MTR | $0, then 1% MTR |
| Abuse | App Attest + Play Integrity + DO buckets | Integrity 10k req/day default | $0 |
| Notifications | Local only (`expo-notifications`, `expo-background-task`) | — | $0 |
| Widget | `expo-widgets` | — | $0 |
| Backup | User-owned (Android Auto Backup E2E; Keepsake file) | 25 MB per app on Android | $0 |
| On-device AI | ExecuTorch embedder (bundled; multi-qa-MiniLM-L6-cos default candidate); on-device LLMs post-v1 | device limited | $0 |
| Security scanning | gitleaks, semgrep CE, osv-scanner, zizmor, actionlint, Dependabot | — | $0 |
| Sound | Phone recordings + CC0 foley | — | $0 (ElevenLabs dropped) |
| Fonts | Instrument Serif / Newsreader / Instrument Sans | free licences | $0 |

**Every remaining cost:**

| Type | Item | Cost | Trigger |
|---|---|---|---|
| Unavoidable | Apple Developer Program | $99/yr | now |
| Unavoidable | Google Play registration | $25 once | now |
| Unavoidable | LLM/VLM API usage (Anthropic default) | Haiku 5.5 $0.10 in / $0.01 cache read / $0.50 out per MTok (prompts ≤100K; $0.50/$2.50 beyond); Sonnet 5.5 $2 / $0.10 / $10 [V-skill]. ≈ $0.23 / $0.51 / $1.82 per light/typical/heavy user-month on Haiku default; $0.55 / $2.16 / $7.90 if Sonnet is the default [relay-scale §8] | usage |
| Plan of record (needs founder approval) | Cloudflare Workers Paid | $5/mo + $0.30/M requests above 10M (~$5.35/mo at 10k DAU) | **First public build.** Free fails hard at 00:00 UTC for everyone, and Paid turns an anonymous flood into a bounded cost. Earlier triggers: 60% of any daily Free limit on 3 consecutive days, or relay CPU p99 >6 ms |
| Conditional | RevenueCat | 1% of MTR | months ≥ $2.5k MTR |
| Conditional | R2 above 10 GB | ~$0.015/GB-mo (UNVERIFIED rate) | unlikely |
| Free but scheduled | Play Integrity quota increase; Apple PCC entitlement; Small Business Program | $0 | apply now |
| Plan of record (needs founder approval) | Custom domain | ~$10–11/yr (UNVERIFIED) | **Launch requirement for the relay:** zone WAF in front of the unauthenticated endpoints (`workers.dev` disabled); also professional legal URLs + free email routing |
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
| `functions/chat` + `_shared/llm` | `relay/` Worker: `/v1/turn` (with L2 as a subrequest), adapters, persona, retry/fallback | W3 |
| `functions/api` (Hono): bootstrap, memory, session, export, account | `/v1/config` (static, signed), `/v1/refresh`; memory/session/export are local; account routes removed | O / W5 |
| `functions/worker` | Device job runner | W2 |
| `functions/scheduler` + push tokens + Expo push + receipts sweep (`push_tokens`) | Device `planProactive` + `reconcile` + local notifications + `expo-background-task`; Worker crons (≤5) only for DO housekeeping | W5 |
| `functions/webhooks` (RevenueCat) + `entitlements`, `internal.webhook_events` | RevenueCat is the source of truth; relay lookup on refresh, cached in InstallDO (optional `/v1/rc-webhook` later) | W5 |
| `functions/health` | `/v1/health` | O |
| `internal.llm_usage`, `usage_daily`, cost alerts | Content-free Worker logs + `SpendDO` daily totals + breaker; Console spend alerts | W5 |
| `internal.persona_cards`, `internal.model_routes` | `packages/persona-artifacts/<version>/` → `relay/src/persona/<version>/` (+ device persona cards) + `packages/contracts/src/routes/routes.ts` and `relay/config/models.ts` (overrides for enable/disable/reorder only, via signed static config) | W3 / O |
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
    src/platform/<capability>/    sqlite, secure-store, key-escrow, embedder, models/<id>/ (relay in v1; each with adapter.json),
                                  notifications, background-task, widgets, attest, purchases, telemetry, backup-targets
    src/composition/              composition root (O); imports the generated adapters.manifest.ts
    src/config/device-models.ts
    plugins/                      config plugins: backup rules, iOS exclude-from-backup, 16 KB checks (O)
  web/                            static legal site → deployed as Worker static assets
relay/                            Cloudflare Worker (stateless LLM relay)
  wrangler.jsonc  src/index.ts  src/core/**                         (O)
  src/routes/{turn,embed}.ts  src/adapters/llm/{anthropic,openai-compat,fixture}/ (+ _shared/ stream encode)  src/persona/  src/retry/  src/safety/ (relay L0 in/out + L2 subrequest)  (W3)
  src/admission/{attest,token,bucket,lease,breaker}/  src/do/{install,household,spend,report,tally}.ts  src/routes/{challenge,register,refresh,reports,tally,forget-device}.ts  (W5)
  config/models.ts                                                  (O; edits gated by eval lock)
packages/
  contracts/        zod: SSE union, RelayTurnRequest, RelayRoutes, route table (routes/routes.ts), ModelEvent mirror, DTOs,
                    backup header, privacy (Purpose, ConsentKey, ConsentToken brand, DataRecipient), config  (O)
  core/             result.ts, errors/, ports/** (O); llm/ router, executor, breaker, backoff, conformance kit (W3);
                    proactive/ planner + reconcile (W5); testing/ (O; importable only from tests)
  companion-brain/  PromptPlanner, PromptProfiles, ToolLoop, SafetyRouter + L0 lexicon (+ deploy-time automaton build), avoid-list, errand policy (W3)
                    src/guard/: SPEC-023 Guard (GuardrailPipeline, validators, slots, review, memory write gate) (W3)
  persona-artifacts/ versioned persona sources → relay persona segments + device persona cards (W3; human review)
  memory/           MemoryRepository, retrieval (FTS+vector+RRF, rank.ts), JsQuantizedIndex, tombstones, extraction schema, patterns (W2)
  storage/          SqlDriver adapter, KeyVault, Drizzle schema, migrations (custom FTS5), outbox repository (W2)
  backup-core/      .sgk format, envelope crypto, snapshot/restore state machine (W2)
  privacy/          consent ledger logic, ConsentToken mint (the only minter), disclosure timer, policy/label generators (W6)
  design-system/    tokens, primitives (W1)
  character/        Skia cutout-rig runtime, state machine, CharacterView (W1)
evals/              promptfoo suites, gate.ts, goldens (W6); eval-lock.json (O, written by gate PRs)
content/reference-shelf/  SPEC-023 Reference Shelf cards (cards/*.json), content build CI (W6; clinician review)
specs/              constitution.md (O); NNN-slug/ per feature (owning stream)
privacy/inventory.yaml (W6)
tools/rig-export/   Blender export_rig.py, atlas packer (W1)
assets-src/         Blender sources, art (W1)
scripts/            store-check.ts, so-align-check.ts (W6); sync-anthropic-caps.ts (W3); spec-lint/spec-trace, gen-adapters.ts, gen-ownership.ts (O)
.maestro/  .github/workflows/  docs/{adr,runbooks,release,design}
```

### 11.2 Workstreams (exclusive path ownership)

| Stream | Goal | Owns (exclusive) |
|---|---|---|
| **W1 — Design system, character, assets** | Premium visual language; Skia cutout rig + Rig Lab; customization UI | `packages/design-system/**`, `packages/character/**`, `tools/rig-export/**`, `assets-src/**`, `apps/mobile/assets/{fonts,rig,sounds,images}/**`, `apps/mobile/app/(dev)/**`, `apps/mobile/app/(customize)/**`, `apps/mobile/src/features/customization/**`, i18n `{design,customize}.json`, `design/**`, `docs/design/**`, `specs/*-character*`, `specs/*-design*` |
| **W2 — Local data platform and memory** | Encrypted DB, keys, schema, migrations, retrieval, memory lifecycle, patterns, backup core + targets | `packages/{storage,memory,backup-core}/**`, `apps/mobile/src/platform/{sqlite,secure-store,key-escrow,embedder,backup-targets}/**`, the local Expo module for Keychain-sync/Block Store (`apps/mobile/modules/key-escrow/**`), `apps/mobile/src/features/notebook/data/**` (repos only), `specs/*-memory*`, `specs/*-storage*`, `specs/*-backup*` |
| **W3 — AI brain and relay generation path** | Model port adapters, router/executor, persona, prompt profiles, safety router (device L0, relay L0 in/out, L2 subrequest), errand policy, relay `/turn`, `/embed` | `packages/companion-brain/**`, `packages/persona-artifacts/**`, `packages/core/src/llm/**`, `relay/src/{routes/turn.ts,routes/embed.ts,adapters/**,persona/**,retry/**,safety/**}`, `apps/mobile/src/platform/models/**`, `scripts/sync-anthropic-caps.ts`, `docs/adr/01xx-brain-*`, `specs/*-brain*`, `specs/*-model*`, `specs/*-crisis*` |
| **W4 — Mobile app core** | Onboarding (Door, age, consent flows, Sitting), chat UI with outbox lane policy, notebook UI, rituals (Ring, shot log, check-ins, Week Dial), errands UI, report, crisis card, AI disclosure UI, Brass Drawer, Erase/Export UI, Bench/home | `apps/mobile/app/_layout.tsx`, `app/(onboarding)/**`, `(home)/**`, `(chat)/**`, `(notebook)/**`, `(rituals)/**`, `(errands)/**`, `(settings)/**`, force-update screen; `apps/mobile/src/features/{onboarding,home,chat,notebook(ui,model),rituals,errands,safety,privacy,settings}/**`; i18n for those namespaces; crisis resources JSON |
| **W5 — Money, limits, proactive** | RevenueCat + paywall + meter; attestation client; relay admission (tokens, buckets, leases, breaker, DOs incl. HouseholdDO), reports/tally/forget routes; proactive planner, notifications, background task, widget | `relay/src/{admission/**,do/**,routes/{challenge,register,refresh,reports,tally,forget-device}.ts}`, `packages/core/src/proactive/**`, `apps/mobile/app/(paywall)/**`, `apps/mobile/src/features/{paywall,proactive}/**`, `apps/mobile/src/platform/{attest,purchases,notifications,background-task,widgets}/**`, i18n `{paywall,notifications}.json`, `specs/*-limits*`, `specs/*-breaker*`, `specs/*-proactive*`, `specs/*-billing*` |
| **W6 — Quality, privacy compliance, release** | Evals + gate, conformance runs, Maestro, CI jobs (non-frozen), store-check, privacy inventory and generated labels, consent ledger + policy generator, legal site, runbooks (OTA server deferred) | `evals/**` (except `eval-lock.json`), `content/reference-shelf/**`, `.maestro/**`, `apps/mobile/__perf__/**`, `.github/workflows/{e2e,nightly,release,security-nightly,post-push-audit}.yml`, `codemagic.yaml`, `.semgrep/**`, `.gitleaks.toml`, `scripts/{store-check,so-align-check}.ts`, `packages/privacy/**`, `privacy/**`, `apps/web/**`, `apps/mobile/store.config.json`, `docs/{release,runbooks}/**`, `specs/*-privacy*`, `specs/*-quality*` |

**Canonical tree rule.** This §11.1 tree is the only module layout. O generates the ownership table, the dependency-cruiser and boundaries globs and SPEC-PROCESS §14 owners from it (`scripts/gen-ownership.ts`); STANDARDS §1 and ALGORITHMS package paths refer to it. Resolved placements: `rank.ts` → `packages/memory` (W2); outbox repository → `packages/storage` (W2) with lane policy in `features/chat` (W4); SPEC-007 spend breaker → W5; consent ledger logic → `packages/privacy` (W6) with the `ConsentToken` brand in `packages/contracts` (O); backup targets → W2; relay stream encode → `relay/src/adapters/llm/_shared` (W3).

**Ground rules (unchanged from 03 §2):**
- One worktree, one branch (`ws/<id>-<slice>`) and one session per stream.
- Small slice PRs, CI green.
- Cross-stream code is imported only after it merges.
- New dependencies, contract changes and frozen-file edits go to O as proposed diffs.
- Human review is required for: prompts, persona and safety; migrations; paywall copy; the native-dependency list; every asset batch; consent and policy copy (new); and any change to `relay/config`.

### 11.3 Frozen interfaces (O-owned after M0)

- `packages/contracts/**` (including the route table and `RelayRoutes`)
- `packages/core/src/{result.ts,errors/**,ports/**,testing/**}`
- New frozen contracts from SPEC-023 / SPEC-025 (proposed diffs; land through O):
  - `contracts/guard.ts`: `Handle` with the per-turn salt, `HandleKind` with `m`, `GuardProfile`, `GuardRuleId`, `StrictReply`, `ToolOutcome.status`.
  - `contracts/shelf.ts`: `ReferenceCard`, `ShelfBundle`, `SHELF_LINK_TOPICS`.
  - `SLOT_FIELDS`.
  - `core/ports/guard.ts` and `core/ports/connectivity.ts`.
  - `contracts/chat/turn-state.ts`: `TurnState`, whose `Reach` includes `portal-suspect`.
  - The relay `contracts/relay/sse.ts` `CkptFrame` and the heartbeat comment rule.
  - `core/errors/catalogue.ts`: `CatalogueId`, `ErrorCopySpec`, `resolveCatalogueId`, `ERROR_COPY`, `COPY_BY_STATE`.
  - The `SupportRef` brand in `contracts/ids.ts`.
- generated files: `adapters.manifest.ts` and the generated SDK lint rules (regenerated by script, never hand-edited)
- root configs: `tsconfig.base.json`, `eslint.config.mjs`, `.dependency-cruiser.cjs`, Prettier, Knip, `turbo.json`, `pnpm-workspace.yaml`, `lefthook.yml`, `.npmrc`, `.nvmrc`, `.gitattributes`
- `pnpm-lock.yaml` and **every** `package.json`
- `apps/mobile/app.config.ts`, `apps/mobile/plugins/**`, `eas.json`, `apps/mobile/src/routes.ts`, `apps/mobile/src/composition/**`, `apps/mobile/src/config/device-models.ts`
- `relay/wrangler.jsonc`, `relay/src/index.ts`, `relay/src/core/**`, `relay/config/**`
- `privacy/inventory.yaml` constants consumed by the relay (`relay.installRetentionDays`) are W6-owned but changes need O sign-off
- `evals/eval-lock.json` (changed only by gate-produced PRs)
- `.github/workflows/ci.yml`, `CLAUDE.md`, `specs/constitution.md`, `docs/adr/0001–0012`

**CLAUDE.md deltas for O to land:**
- Replace `supabase/config.toml` and edge `_shared/core` with the relay equivalents in the frozen list.
- Drop the Supabase MCP rule.
- Secrets: `wrangler secret put` / `eas env`.
- Drop "CI must be green via required checks" in favour of the merge guard in §9.

### 11.4 Merge order (O integrates; `pnpm verify` + Android Maestro after each merge)

1. **M0** (Dec 7–8), including spikes 1–5 plus S-1 (vector p95), 7 (ExecuTorch on RN 0.88) and 9 (Android backup rules), because their fallbacks are native and the native freeze is Dec 14. The founder uploads the first AAB to the Play internal track.
2. **W2-S1** (DB, keys, schema v0, migrations, `cipher_version` guard, **key-escrow Expo module**), **W1-S1** (tokens, primitives, rig spike), **W6-S1** (CI jobs, eval harness, legal site as Worker static assets, privacy inventory v0) — Dec 9. Lite specs for build #1 merged by Dec 8 (SPEC-PROCESS §14).
3. **W5-S1a admission stub** (token verify; `admit` that always admits and returns a lease; single-row InstallDO) merges **with or before** **W3-S1** (relay `/turn` with the Anthropic adapter + fixture, L2 subrequest, relay L0, `RelayModelProvider`, persona v0 stub, cache layout) — Dec 9–10. Then **W5-S1b** (challenge/register/refresh, real buckets, receipts with `seq`, settlement, session grace).
4. **W4-S1** (onboarding with consent, health-context step and age; chat UI + outbox + L0 crisis card + degraded-surface 988 line; notebook read) — Dec 10.
5. **Closed-test build #1** (Dec 10–11): real streaming chat with local memory v0, relay with **probation tier for everyone, no attestation**, consent. This starts the Play 14-day clock.
6. **W2-S2** (retrieval with send-time delta, non-blocking extraction, Forget/Strike/topic wipe, patterns), **W3-S2** (router/fallback/breaker/retry, output-side safety, escalation, signed continuation), **W1-S2** (rig runtime + Rig Lab), **W4-S2** (notebook edit, rituals, report, Brass Drawer) — Dec 11–13. Key-escrow go/no-go on Dec 12.
7. **W5-S2** (attestation for real, HouseholdDO, RevenueCat, paywall, ink meter, SpendDO breaker with tier pools and `R70`, planner + local notifications, widget, background task) and **W2-S3** (backup-core, Keepsake, opt-in Android Auto Backup, Spare Key, erase tombstone) — Dec 13–14.
8. **Native freeze + build #2** (Dec 14): real attestation.
9. **W3-S3** (persona v1 via Opus offline, errands tool loop with leases, Sunday Letter, Visit Brief), **W4-S3**, **W1-S3**, **W5-S3** (real store products), **W6-S2/S3** (Maestro flows incl. privacy canary, crash-with-crisis-card, degraded-1027-shows-988, store-check incl. 16 KB, generated labels, runbooks) — Dec 15–17.
10. **Build #3 = iOS review candidate** (Dec 18). After that the 03 timeline stands: iOS live around Jan 5, Android around Jan 8–12.

### 11.5 Revised M0 scaffold brief (one session, blocking, Dec 7–8)

The authoritative brief is the one returned with the final review (it is reproduced here so the doc stands alone).

**Owned paths (O only):** root configs, `pnpm-lock.yaml` and every `package.json`, `packages/contracts/**`, `packages/core/src/{result.ts,errors/**,ports/**,testing/**}`, `apps/mobile/{app.config.ts,plugins/**,src/composition/**,src/routes.ts,src/config/device-models.ts}`, `eas.json`, `relay/{wrangler.jsonc,src/index.ts,src/core/**,config/**}`, `.github/workflows/ci.yml`, `CLAUDE.md`, `specs/constitution.md`, `docs/adr/0001–0012`, `scripts/{spec-lint,spec-trace,gen-adapters,gen-ownership}.ts`. Every other path in §11.1 is created only as a typed stub for its owning stream.

**Repo and tooling**
- pnpm 10 + Turborepo workspace with the §11.1 tree; `scripts/gen-ownership.ts` emits the ownership table and lint globs from it.
- Every owned entry file is created as a typed stub at its final path: adapter `index.ts` + `adapter.json` files, route files, relay route modules, DO classes (`InstallDO`, `HouseholdDO`, `SpendDO`, `ReportDO`, `TallyDO`) and feature `index.ts` files.
- tsconfig on TS 6.x with the §7 flags.
- ESLint flat config per STANDARDS §9.1 **with the M0 fixes**: `max-params` off under `src/hot/**`; `check-file` excludes `apps/mobile/app/**`; test/bench files exempt from the purity rule; `@slowglass/core/testing` importable only from tests. Validated on an M0 fixture before freezing.
- dependency-cruiser rules from STANDARDS §9, with the storage rule `pathNot: '^(packages/storage|apps/mobile/src/platform/(sqlite|secure-store))/'`, `mobile-never-imports-relay`, and SDK rules generated from `adapter.json`.
- Prettier, Knip, lefthook (Node scripts), `.gitattributes` with `eol=lf`, `.npmrc` with `minimumReleaseAge` and `onlyBuiltDependencies`, `.nvmrc`, Renovate.
- Claude Code merge-guard hook + `pnpm ship` + post-push audit workflow (replaces GitHub Pro rulesets).

**Contracts and core v0 (one batched contracts PR per day after M0)**
- `result.ts`; `errors/` = STANDARDS §4.2 taxonomy with `StreamDropped` added to `ProviderCode`, `PROVIDER_POLICY`, `isRetryable`, `userMessageKey` (`errors.provider.continuing` after the first token), `Defect`, `assertNever`.
- `ports/{model,embedding,storage,keyvault,vector,fulltext,memory,consent,audit,backup,key-escrow,notifications,attest,entitlements,clock,idgen,logger,live-query}.ts`; `ProviderKind` as a branded string; `ModelRequest` with `toolChoice`/`sampling`/`operatorNotes`, `Message.role` limited to `user | assistant`, image parts as base64 plus `image_ref`.
- zod contracts: the SSE union (`meta|mood|delta|tool_call|ckpt|safety|replace|quota|usage|done|error`, unknown frames and `: hb` comment lines skipped; `meta` carries the lease, `quota` the seq receipt, `ckpt` the signed checkpoint that replaces `contSig`, SPEC-025); `RelayTurnRequest` (with `sessionId`, `sessionStartedAt`, `step`, `lease`); `RelayRoutes` (§5.1 names); the route table with `locality`; `Capabilities`, `DataRecipient`; privacy `Purpose`/`ConsentKey`/`ConsentToken` brand and `consent_event` DDL (privacy spec §6.1–6.2, `at` INTEGER epoch ms); `.sgk` header; signed config; report payload (no email field).
- JSON-Schema snapshots, fixture transcripts, the conformance-kit skeleton (including the mid-stream-529-no-replace and forced-tool-choice goldens) and the fixture provider.

**Mobile app**
- Expo SDK 58, bundle ID `com.jcmazza.<codename>`, `runtimeVersion: {policy:'fingerprint'}`, `supportsTablet:false`, EAS Update Free channel, `updates.checkOnLaunch` deferred until S2 has been shown (S2 discloses the update check), RevenueCat configured only when the paywall opens.
- **Native modules installed now** (the freeze is Dec 14): `expo-sqlite` (SQLCipher + FTS5), `expo-secure-store`, `expo-crypto`, `react-native-quick-crypto` (+ nitro-modules ≥0.36), `react-native-executorch` (telemetry off) with the bundled embedder; `expo-notifications`, `expo-background-task`, `expo-widgets`, `@expo/app-integrity`, `expo-age-range`, `expo-local-authentication`, `react-native-purchases`, `@sentry/react-native`; `@shopify/react-native-skia`, `react-native-reanimated`, `expo-haptics`, `expo-audio`, `expo-print`, `expo-sharing`, `expo-calendar`, `expo-localization`, `expo-font`, `expo-updates`, `expo-file-system`. Stubs for the local modules `key-escrow` (W2-S1) and, if `@expo/app-integrity` lacks it, `devicecheck-token`.
- **Not installed in v1:** `@react-native-ai/*`, `ai@7`, `op-sqlite`, Rive, supabase-js, apple-authentication, Google sign-in, MMKV.
- **Unverified:** whether every listed module supports RN 0.88 New Architecture. If one lags, apply the plan's "drop one SDK version" rule.
- **Config plugins (O):** Android `dataExtractionRules` include-only `files/backup/` with `disableIfNoEncryptionCapabilities` (folder stays empty until `backup.os`); iOS DB exclude-from-backup and file protection class C; App Attest entitlement; age-range entitlement; Sentry native options (no user, no installation id, scrubbed messages, `enableMemoryIntrospection:false`); no `USE_EXACT_ALARM`.
- Composition root wired to stub adapters via the generated manifest; `routes.ts` and stub route files for every group; a `(dev)` gallery and bench route.
- The DB bootstrap is real from day 1: DEK → `PRAGMA key` → `cipher_version` guard → migrations v0.

**Relay**
- `wrangler.jsonc`: `compatibility_date` 2026-11-17 or later (needed for `request.signal` disconnect delivery, SPEC-025 §16.5 item 4); SQLite-backed DO classes `InstallDO`, `HouseholdDO`, `SpendDO`, `ReportDO`, `TallyDO`; static assets for `/v1/config`, `/v1/health` and legal pages (Worker not run); Rate Limiting binding on `/register` and `/challenge` only; `observability.logs.invocation_logs: false`, `head_sampling_rate: 0.1`; no KV namespace; `workers_dev: false` for production with the custom-domain route (dev keeps `workers.dev`).
- `src/core`: HTTP and SSE encoder, zod entry validation (role allowlist, per-route body caps), env with the `LLM_MODE=fixture` production guard, content-free logger, one top-level try/catch error mapper that never logs `.message`.
- `/v1/turn` backed by the fixture provider with a stub `admit` that returns a lease; the prebuilt L0 automaton loaded as typed arrays.
- Tests on `@cloudflare/vitest-pool-workers` (name and version UNVERIFIED; check with Context7), including `rowsWritten == 1` per admit. `wrangler deploy --dry-run` runs in CI.

**CI (`ci.yml`, GitHub Actions Free; ubuntu-slim first, path filters, caching)**
- Static checks (typecheck, ESLint, depcruise, Knip, Prettier, expo-doctor), `gen-adapters --check`, `gen-ownership --check`.
- Unit tests (Vitest for packages and relay, Jest + RNTL for the app); benches report-only on ubuntu-slim, gating on the self-hosted Windows runner.
- Contracts snapshot diff and `spec-lint` / `spec-trace` (lite mode until Dec 18).
- Security: gitleaks, semgrep CE (no provider hosts or keys in mobile, no content in logger calls, `LLM_MODE` only in config), osv-scanner, zizmor, actionlint, pinact SHA pins.
- `routes-locked` (fails if any chain entry, or any `chat.*` device entry, lacks an eval-lock record); `resolveChain` non-empty property; `sync-anthropic-caps --check` (non-blocking until W3-S1); the bundle-secret grep on `expo export`; the 16 KB `.so` alignment check on release AABs.

**Specs and ADRs**
- `specs/constitution.md` (C1–C9 as amended in §1) plus templates; lite specs for SPEC-001/003/005/006/008/009/014 by Dec 8.
- ADRs (MADR minimal): 0001 ownership and frozen interfaces (canonical tree, generated globs); 0002 local-first data ownership; 0003 history and thinking policy; 0004 memory-as-data; 0005 on-device migrations; 0006 secrets (`wrangler secret put` / `eas env`; agents never touch keys); 0007 errors as values; 0008 module boundaries; 0009 SQLite driver + OpenSSL risk acceptance + RefDevice-A; 0010 model port, generated adapter manifest and eval-gated swaps; 0011 relay admission, leases, session grace, crisis exemption, RevenueCat key scopes; 0012 Skia rig replacing Rive.

**Spikes in M0 (pass/fail appended to the ADRs; fallbacks that are native must be decided before Dec 14)**
1. SSE through a Worker into `expo/fetch` on an **Android release APK**, no buffering or compression on `text/event-stream`.
2. expo-sqlite SQLCipher: open time, wrong key → `WrongKeyOrCorrupt`, missing cipher → `CipherUnavailable`.
3. Worker CPU for a **cold** `/turn` including the prebuilt lexicon load, the assertion check and a streamed 400- and 2,000-token turn on Free.
4. App Attest verify CPU on a cold Free isolate.
5. The Skia rig: 150-vertex mesh + 20-part atlas + scute shader at 60 fps on a low-end Android device and an iPhone.
6. S-1 vector search p95 at 10k on RefDevice-A (≤25 ms). Post-freeze fallback if it fails: a lower N cap, else FTS-only (SG-MEM-004).
7. ExecuTorch on RN 0.88 with the embedder; peak RSS during embedding on a 4 GB device.
8. Android backup/device-transfer exclusion with an empty folder before consent (`bmgr backupnow`).

**Spikes in W-streams, week 1:** background task opening the DB while locked (W5); Forget canary scan (W2); Rate Limiting binding on Free (W5); Maestro on Codemagic's free Mac (W6); preserved-thinking check (W3); Haiku vs Sonnet at effort `low`/`medium` (W3 day 1); multi-qa-MiniLM-L6-cos vs all-MiniLM-L6-v2 recall@8 against the gte-small baseline (W2).

**Done when**
- `pnpm verify` is green on Windows and in CI.
- The dev build installs on the Android emulator and on the iPhone (EAS cloud build).
- The first production AAB exists and is on the Play internal track.
- The relay deploys to `*.workers.dev` (dev) and answers a fixture `/turn` with a lease, through the probation path; `rowsWritten == 1` per admit passes in the Workers-runtime test.
- Spikes 1–8 have recorded pass/fail and, for any fail, the chosen pre-freeze fallback.

---

## 12. Founder decisions and actions (all free unless noted)

1. **Approve Workers Paid ($5/mo) from the first public build** (plan of record). Without it, the Free plan's 00:00 UTC reset is a fleet-wide hard wall, and an anonymous flood is an outage rather than a cost.
2. **Approve a custom domain (~$10/yr)** so the relay sits behind the free zone WAF (and for legal URLs and email routing).
3. **Keep RevenueCat** (free below $2.5k MTR, then 1%) or build StoreKit 2 / Play Billing verification in the relay at a 0% fee. Recommended: keep it.
4. Set the ink-well defaults (`INK_RATE` / `INK_CAP`), the session grace (`GRACE_TURNS` = 8), the safety bucket ($1/day, 200 turns), `HOUSEHOLD_MAX` (3), the probation pool share (5%) and the Sitting allowance (15 Sonnet turns).
5. Accept that if the key-escrow module misses the Dec 12 go/no-go, v1 restore on a new phone needs the Spare Key.
6. Apply for the Apple Private Cloud Compute entitlement and the Small Business Program. Request a Play Integrity quota increase when the time comes.
7. Accept the Android OpenSSL residual risk (ADR-0009).
8. **Organization vs personal developer accounts.** A D-U-N-S number is free. An organization account removes Google's 12-tester rule and fits Apple 5.1.1(ix).
9. Raise the Anthropic tier before launch. Set Console spend limits on both the dev and prod workspaces.
10. Counsel questions:
   - Whether an E2E-encrypted blob in iCloud Drive breaches 5.1.3(ii).
   - Whether user-owned OS backups count as "collected" on the store labels.
   - CMIA §56.06.
   - Anthropic retention wording; ZDR eligibility; whether a daily-rotating `metadata.user_id` allows "Not linked".
   - The anonymous report/tally proof and the "device-reported" SB 243 figure.
11. Product questions from the proactive research:
   - Is the first letter at install + 7 days, or on the first Sunday from day 7?
   - Should Shot Day reminders continue beyond 8 weeks if the app isn't opened?
   - A T-3 supply follow-up if the alert isn't marked handled?
   - A quiet-hours shift on rough days?
   - How long to suppress notes after a crisis flag (proposal: 72 h)?
12. **SPEC-025 (connectivity and errors) founder decisions** (§16.4):
   - F1: no on-device fallback in v1; use Letters mode. A "Pocket notebook" `chat.local` route comes in v1.1 under its own spec.
   - F2: ask about a stale letter after 72 h, with a "keep it as a note" option.
   - F3: a v1.1 encrypted 5-minute resume buffer in the InstallDO, only if the measured drop rate exceeds ~2% of turns.
   - F4: a 7-day offline entitlement grace.
   - F5: the dozing-card honesty line.
   - F6: tell Members when replies get shorter, in the meter only.
   - F7: with a screen reader, read the flavour clause after the plain text, or omit it.
   - F8: "We're sorry" vs impersonal apologies.
   - F9: continuation cap of 12,000 chars (applied here in §4.2, replacing 4k).
   - F10: email-only support channel.
13. **SPEC-023 (guardrails and grounding) founder decisions** (§17):
   - F1: keep D11 for v1; `chat.local` in v1.1 under `strict`.
   - F2: approve the §15 eval gates.
   - F3: clinician review of shelf cards. This is the only non-free item. The launch target is 12–15 cards, and sign-off is a release gate.
   - F4: a one-sentence hold-back (≈ 1–2 s) with an optional rig typing animation.
   - F5: pencil corrections visible to the user. Safety corrections are always visible.
   - N1: the name "Reference Shelf" is provisional; it replaces "Almanac", which collides with 07 and 02.
   - N2: the marker glyphs `⟦ ⟧` and the 2-character handle salt can be changed by config.
   - N3: paste detection uses a heuristic until a native paste-event spike.

---

## 13. UNVERIFIED register (carry into spikes and ADRs)

- **Cloudflare:**
  - Rate Limiting binding enforced on Free.
  - App Attest verify within 10 ms on a cold isolate.
  - SSE buffering on Workers / `expo/fetch` on Android.
  - Billing for tokens generated before an abort.
  - `@cloudflare/vitest-pool-workers` name.
  - Number of WAF custom rules on a Free zone (reported as 5).
  - (Resolved 2026-12-06 [V]: Workers Logs on by default with invocation logs, now disabled in config; 1027 at 00:00 UTC; 50 subrequests; `waitUntil` 30 s after disconnect; 100 MB request bodies on Free zones; `setAlarm()` billed as a row written; Free zone has 1 rate-limiting rule, per-IP, 10 s.)
- **On-device and storage performance:**
  - On-device vector, FTS and retrieval timings on RefDevice-A; Skia rig frame cost.
  - ExecuTorch on RN 0.88; `expo-ai` in SDK 58.
  - Whether `@react-native-ai/apple` exposes PCC.
  - The Apple FM refusal rate on our GLP-1 sets.
- **Expo modules:** whether `@expo/app-integrity` exposes iOS DeviceCheck `generateToken`; whether Play Integrity Standard requests share the 10k/day quota; what users see past the EAS Update 1k MAU cap; the `EAS-Client-ID` header that `expo-updates` sends on each check (reported from `expo/expo` FileDownloader.kt; re-verify on SDK 58).
- **Self-hosted model:** vLLM request-logging flag name and default for the pinned version.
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
- **From SPEC-023 / SPEC-025:**
  - A native paste event via an Expo module (React Native's `TextInput` documents none; N3).
  - Whether iOS reports `inactive` for a Control Centre airplane toggle on every supported version (DC-6).
  - The Durable Objects free-tier request allowance against the retry-only duplicate check.
  - Salt and marker token cost, and whether models copy salted handles accurately (N2).
  - Single-token datamark characters per tokenizer.
  - Output L2 latency with the three extra labels (3 s cap).
  - `request.signal` disconnect delivery on the deployed relay: requires `relay/wrangler.jsonc` `compatibility_date` ≥ 2026-11-17 (§11.5).
- **Estimates:** all numeric thresholds (fusion weights, Jaccard 0.6, cosine 0.9, the significance table, bucket sizes, breaker levels) are config to be tuned by evals; usage-profile estimates (vectors per install, turns per DAU).

---

## 14. Sources (primary; full lists in each `06-raw-*.md`)

- Final-review checks (read 2026-12-06): Workers Logs defaults https://developers.cloudflare.com/workers/observability/logs/workers-logs/ · WAF rate-limiting availability by plan https://developers.cloudflare.com/waf/rate-limiting-rules/ · static-asset billing https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ · Sentry RN filtering (native events not filtered by JS `beforeSend`) https://docs.sentry.io/platforms/react-native/configuration/filtering/ · Expo App Integrity API https://docs.expo.dev/versions/latest/sdk/app-integrity/
- Cloudflare: Workers limits https://developers.cloudflare.com/workers/platform/limits/ · Workers pricing https://developers.cloudflare.com/workers/platform/pricing/ · Durable Objects pricing https://developers.cloudflare.com/durable-objects/platform/pricing/ and limits https://developers.cloudflare.com/durable-objects/platform/limits/ · KV limits https://developers.cloudflare.com/kv/platform/limits/ · Rate Limiting binding https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ · R2 pricing https://developers.cloudflare.com/r2/pricing/ · Secrets https://developers.cloudflare.com/workers/configuration/secrets/
- Anthropic: data retention https://platform.claude.com/docs/en/manage-claude/api-and-data-retention · errors https://platform.claude.com/docs/en/api/errors · TypeScript SDK https://github.com/anthropics/anthropic-sdk-typescript · model IDs, pricing, sampling/prefill/forced-tool 400s, mid-conversation system messages, 512-token cache minimum, refusal fallbacks: bundled claude-api skill (model table cached 2026-11-03)
- Apple: App Review Guidelines https://developer.apple.com/app-store/review/guidelines/ · App Privacy details https://developer.apple.com/app-store/app-privacy-details/ · App Attest https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server · fraud risk https://developer.apple.com/documentation/devicecheck/assessing-fraud-risk · local notifications https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app · UILocalNotification 64 cap https://developer.apple.com/documentation/uikit/uilocalnotification · Foundation Models acceptable use https://developer.apple.com/apple-intelligence/acceptable-use-requirements-for-the-foundation-models-framework/ · Private Cloud Compute https://developer.apple.com/private-cloud-compute/ · default data protection entitlement https://developer.apple.com/documentation/bundleresources/entitlements/com_apple_developer_default-data-protection
- Android/Google: Auto Backup https://developer.android.com/identity/data/autobackup · Block Store https://developers.google.com/identity/blockstore/android · 16 KB page sizes https://developer.android.com/guide/practices/page-sizes · exact alarms https://developer.android.com/about/versions/14/changes/schedule-exact-alarms · Play Integrity https://developer.android.com/google/play/integrity/overview and device recall https://developer.android.com/google/play/integrity/device-recall · ML Kit GenAI https://developers.google.com/ml-kit/genai · Play Age Signals https://developer.android.com/google/play/age-signals/v3/use-age-signals-api
- Expo: SQLite https://docs.expo.dev/versions/latest/sdk/sqlite/ · SecureStore https://docs.expo.dev/versions/latest/sdk/securestore/ · Crypto https://docs.expo.dev/versions/latest/sdk/crypto/ · Notifications https://docs.expo.dev/versions/latest/sdk/notifications/ · Background task https://docs.expo.dev/versions/latest/sdk/background-task/ · Widgets https://docs.expo.dev/versions/latest/sdk/widgets/ · App Integrity https://docs.expo.dev/versions/latest/sdk/app-integrity/ · Age range https://docs.expo.dev/versions/latest/sdk/age-range/ · Custom updates server https://docs.expo.dev/distribution/custom-updates-server/ · Pricing https://expo.dev/pricing · issues expo/expo#43455, #51329, #51975
- Storage/AI libraries: SQLite FTS5 https://www.sqlite.org/fts5.html · op-sqlite https://github.com/op-engineering/op-sqlite/blob/main/docs/docs/installation.md · sqlite-vec https://github.com/asg017/sqlite-vec/blob/main/site/features/vec0.md · react-native-executorch benchmarks https://docs.swmansion.com/react-native-executorch/docs/0.9.x/benchmarks/inference-time · react-native-quick-crypto https://github.com/margelo/react-native-quick-crypto · react-native-skia hooks https://github.com/wcandillon/react-native-skia/blob/main/apps/docs/docs/animations/hooks.md
- Services and pricing: GitHub Actions billing https://docs.github.com/en/billing/concepts/product-billing/github-actions · runner pricing https://docs.github.com/en/billing/reference/actions-runner-pricing · rulesets https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets · Codemagic https://codemagic.io/pricing/ · Supabase https://supabase.com/pricing · Sentry options https://docs.sentry.io/platforms/react-native/configuration/options/ · RevenueCat https://www.revenuecat.com/pricing/ and restore behaviour https://www.revenuecat.com/docs/projects/restore-behavior
- Law: Washington My Health My Data Act RCW 19.373 https://app.leg.wa.gov/RCW/default.aspx?cite=19.373.010 (others in `06-raw-privacy-compliance.md` §4, some SECONDARY)
- Process: Spec Kit https://github.com/github/spec-kit/blob/main/spec-driven.md · EARS https://alistairmavin.com/ears/ · MADR https://adr.github.io/madr/
