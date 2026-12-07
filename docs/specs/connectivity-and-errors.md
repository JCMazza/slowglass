---
id: SPEC-025            # proposed number; O allocates. Merges the SPEC-025 (connectivity) and SPEC-026 (error copy) proposed in 08-raw-grounding §8
title: Connectivity resilience and friendly error UX
status: draft
owner: W4 (turn state machine, composer, outbox lane policy, copy, screens) · W3 (relay checkpoints, heartbeats, continuation, duplicates) · W2 (outbox, draft and message DDL) · W6 (copy lint, Maestro, fault-injection suite)
reviewers: [O, human]    # human: user-facing safety-adjacent copy, paywall copy, a rate-limit-adjacent chat-lane pause, a migration, and the safety-letter rules (SG-NET-043, SG-ERR-032)
safety_critical: true    # changed in review: this spec now decides when a crisis letter is sent (SG-NET-043), what an offline crisis letter shows (SG-ERR-032) and how output screening survives drops (SG-NET-048/049). SG-CRS-001/008/009 stay normative.
systems: [app, relay, Outbox, Composer, Connectivity, Brain, copy lint, CI pipeline]
areas: [NET, ERR]        # new area codes: proposal to O (SPEC-PROCESS §3)
adrs: [ADR-0007 errors-as-values, ADR-0011 relay-on-workers]
flags: [net_ckpt_reveal, net_probe_own_health, net_outbox_coalesce, net_late_delivery_note, err_catalogue_v1]
contracts: [Connectivity port, TurnState, Reach (+portal-suspect), CkptFrame (chars = emitted), SSE heartbeat, Continuation v2 (+withheld), OperatorNote.late_delivery, OperatorNote.go_on, outbox/draft/message DDL (+raw_tail, +parts_json, +paused_until), CatalogueId, ErrorCopySpec, resolveCatalogueId, SupportRef, NET_CFG, log events]
supersedes: null        # amends (via O): SPEC-001 userMessageKey, SPEC-005 SSE frames/continuation/duplicates, SPEC-018 outbox, SPEC-019 reveal unit
date: 2026-12-06
---

# SPEC-025: Connectivity resilience and friendly error UX

<!-- Inputs: docs/research/08-raw-connectivity.md, 08-raw-error-ux.md, 08-raw-grounding.md §5–6; 06 §0, §4.2, §5.1–5.5;
     STANDARDS §4, §7, §8, §11, §12; ALGORITHMS H2, H4, H9, H12; privacy spec SG-CRS, SG-RPT-005, SG-ERS-003; 07 copy lint.
     Tags: [V] read on the primary source, [V-ctx7] Context7, [V-src] library source at the pinned tag (via the raw notes),
     [S] search summary only, UNVERIFIED needs a spike, [D] decision made here.
     Length: this file exceeds the 250-line target because the catalogue is normative. O may split it into
     docs/specs/025-connectivity-and-errors/{spec,design,catalogue}.md (SPEC-PROCESS §3) without changing any ID. -->

## 1. Problem

Hollis's replies need a cloud model, so chat needs a connection. Phones lose it constantly: airplane mode, lifts, captive portals in clinics, Wi-Fi to cellular handovers, the app being suspended mid-reply, our relay hitting its daily quota (Error 1027), the provider returning 429/529. Today's design has four gaps: no network timeouts exist by default (RN 0.88 OkHttp and `expo/fetch` on iOS both set 0) [V-src]; a client-side drop leaves the phone with no signed continuation, because `contSig` only arrives in the `error` or `done` frame (06 §5.5); the relay refuses a safe retry of a request lost before the first byte as `InvalidRequest(duplicate)`; and `userMessageKey()` collapses every network failure into two keys, so a captive portal and an outage read the same. Founder requirements B and C ask for resilience, plain kind messages with no jargon, and a guarantee that typed text is never lost.

## 2. Goals and non-goals

- Goal: everything local works offline from a cold start; chat degrades in three honest steps (seamless continuation → "In the post" outbox → Letters mode) and never loses a letter or a shown word.
- Goal: one persisted, exhaustive chat-turn state machine with JS-enforced timeouts, pre-first-byte-only retries and relay-signed checkpoints that make every shown character resumable.
- Goal: a complete error-copy catalogue: every taxonomy code and every turn state maps, at compile time, to plain, blame-free copy with at most two actions; Hollis's voice is dropped where clarity or safety needs it.
- Goal: accessibility (one announcement per change, never colour alone, no auto-dismiss of actionable notices) and a content-free support reference.
- Non-goal: an on-device generative Hollis. 06 §0.5 is normative for v1 (Letters mode). §6.9 only reserves the labelling contract; founder decision F1.
- Non-goal: a server-side resume buffer (v1.1 option, F3), background chat sends (v1 sends chat only in the foreground), Multipath TCP.
- Non-goal: guardrail logic (SPEC-023, `docs/specs/guardrails-and-grounding.md`). This spec supplies the transport reveal unit (the relay checkpoint) that SPEC-023's sentence release (SG-GRD-005/006) runs on, and fixes that guardrail outcomes are never worded as errors.
- Non-goal: relay-to-provider retries and fallback (06 §5.5, SPEC-004 stay normative).

## 3. Requirements (EARS)

### 3.1 Never lose a letter (NET)

- SG-NET-001 (event) When the user taps Send, the app shall commit the letter row with its ordered typed and pasted parts, its outbox row and the draft clear in one database transaction before starting any network request.
- SG-NET-002 (unwanted) If that commit does not succeed, then the Composer shall keep the typed text and pasted-text chips in the input.
- SG-NET-003 (state) While reach is offline, portal, portal-suspect or relay-unreachable, the app shall keep the Send control enabled.
- SG-NET-004 (event) When a letter is committed while the turn cannot be sent, the app shall show it in the transcript with the "In the post" status within 300 ms.
- SG-NET-005 (event) When the app starts, the app shall move every turn found in sending, streaming or continuing to partial if it holds a checkpoint and to queued otherwise.
- SG-NET-006 (ubiquitous) The app shall allow at most one non-terminal chat turn per conversation.
- SG-NET-050 (event) When the user chooses Edit or Delete letter on a letter whose turn is queued, waiting-for-network or held, the app shall, in one database transaction, delete the outbox row and the letter and (for Edit) write the letter's parts into the draft, before opening the composer.
- SG-NET-051 (state) While a letter's turn is sending, streaming or continuing, the app shall disable Edit and Delete letter on it and label it "Sending".
- SG-NET-052 (ubiquitous) The Composer shall cap a letter at `cfg.net.letterMaxChars` (8,000) and show a visible character count from `cfg.net.letterCountFromChars` (7,000).

### 3.2 Outbox ("the letter waits for the post")

- SG-NET-007 (event) When reach changes to online, the Outbox shall start draining after a uniformly random delay of 0 to `cfg.net.drainJitterMs` (2 s).
- SG-NET-008 (ubiquitous) The Outbox shall send consecutive unsent letters of one conversation in the order they were written, combined into as few turns as keep each turn's user content within `cfg.net.turnMaxChars` (12,000), never splitting or truncating a letter.
- SG-NET-009 (event) When a coalesced turn contains a letter written more than `cfg.net.lateDeliveryMin` (60) minutes before sending, the app shall attach a `late_delivery` operator note carrying each letter's local writing time.
- SG-NET-010 (state) While the app is not in the foreground, the Outbox shall not send chat turns.
- SG-NET-011 (event) When the L0 screen flags a letter, the Outbox shall give its row `priority: 'safety'` so that it is sent before any other row.
- SG-NET-043 (unwanted) If a turn contains a letter with `priority: 'safety'`, then the Outbox shall send that turn as soon as reach allows, without moving it to `held{dozing|quota|letters-mode}` or keeping it behind the chat-lane pause, so that the relay can apply SG-CRS-006 (device holds apply to such a turn only for `consent-needed` and `update-required`).
- SG-NET-012 (event) When a letter without `priority: 'safety'` has been unsent for `cfg.net.staleLetterH` (72 h) and the app is in the foreground with reach online, the app shall ask once whether to send it now or keep it as a note.
- SG-NET-013 (state) While reach is offline or portal, the Outbox shall not count scheduled retries against a row's attempt budget.

### 3.3 Timeouts, retries and the chat-lane pause

- SG-NET-014 (ubiquitous) The app shall enforce every network timeout in JavaScript with an `AbortSignal`.
- SG-NET-015 (ubiquitous) The app shall classify an aborted request by which signal fired and not by the error's name.
- SG-NET-016 (unwanted) If no response headers arrive within `cfg.net.headersMs` (10 s, or 20 s while slow), then the app shall abort the attempt and apply the pre-first-byte retry policy.
- SG-NET-017 (unwanted) If no SSE frame arrives within `cfg.net.firstFrameMs` (5 s, or 10 s while slow) after the headers, then the app shall abort the attempt and apply the pre-first-byte retry policy.
- SG-NET-018 (unwanted) If no frame or heartbeat arrives for `cfg.net.idleMs` (20 s, or 35 s while slow) after the first frame, then the app shall treat the stream as dropped.
- SG-NET-019 (ubiquitous) The app shall retry a turn step only before its first frame, with at most 3 attempts in total and full-jitter delays drawn from [0, min(8 s, 1 s × 2^n)].
- SG-NET-020 (unwanted) If a step's pre-first-byte attempts are exhausted or `cfg.net.preFirstByteBudgetMs` (25 s, or 45 s while slow) elapses, then the app shall move the turn to waiting-for-network and keep the letter.
- SG-NET-021 (event) When 3 consecutive pre-first-byte failures occur within 60 s and a probe also fails, the Outbox shall set the chat lane's `pausedUntil` to now + 30 s, doubling per consecutive pause up to 5 min.
- SG-NET-022 (event) When the relay answers with 503 or 429 and `Retry-After`, or with Cloudflare 1027, the Outbox shall set the chat lane's `pausedUntil` to now + `Retry-After`, or for 1027 to the next 00:00 UTC (the Workers Free daily reset).
- SG-NET-023 (state) While now < the chat lane's `pausedUntil`, the Outbox shall send no chat turn except a `priority: 'safety'` turn (SG-NET-043); at `pausedUntil` one trial turn goes before the lane resumes.
- SG-NET-024 (event) When a turn is cancelled, the app shall leave retry counters and the chat-lane pause unchanged.

### 3.4 Streams, checkpoints and continuation

- SG-NET-025 (ubiquitous) The relay shall emit a `ckpt` frame at each sentence end and at least once every 200 characters of emitted text, with `chars` = cumulative UTF-16 units emitted.
- SG-NET-026 (state) While a turn's response is open and no frame has been written for 10 s, the relay shall write an SSE heartbeat comment.
- SG-NET-027 (ubiquitous) The app shall display assistant text only as SPEC-023 Guard-released sentences whose end lies at or before the most recent checkpoint cut (reveal cursor = min(last released sentence end, last cut)), whether flag `net_ckpt_reveal` is on or off.
- SG-NET-028 (ubiquitous) The app shall not remove displayed assistant text except in response to a `replace` frame or a SPEC-023 `crisis_output` hit.
- SG-NET-044 (event) When a `ckpt` frame arrives, the app shall persist, in one transaction with the checkpoint columns, the exact text the relay emitted up to that cut in the encrypted `message.raw_tail` column, which is never displayed, copied, exported or backed up and is deleted when the turn completes or its checkpoint expires.
- SG-NET-029 (event) When a stream drops after its first frame while reach is online or unknown, the app shall request a continuation signed by the last checkpoint within 2 s, with `continuation.text` taken from `raw_tail` and never derived from display text.
- SG-NET-045 (ubiquitous) The app shall send in every continuation the `withheld` UTF-16 ranges of `continuation.text` that the Guard withheld, for the relay to render as the elision "[a line was set aside]" in the escaped quote block (relay side: §6.1).
- SG-NET-046 (unwanted) If a withheld range in a dropped turn carries the SPEC-023 rule `dosing`, `weight_praise` or `crisis_output`, then the app shall issue, instead of a continuation, a `go_on` step whose history holds only the Guard-released prefix.
- SG-NET-047 (unwanted) If a turn whose guard profile is `strict` drops before anything is released, then the app shall discard the partial and re-issue the step as a fresh request with no continuation, under the same pre-first-byte retry budget.
- SG-NET-048 (event) When the relay accepts a continuation, the relay shall run its output L0 over the verified continuation prefix and emit any `replace` before the first new delta.
- SG-NET-049 (event) When a turn enters `partial` or `cancelled` with released text, the app shall run SPEC-023 `review()` on the released sentences and attach a request for output L2 labels on that text to the conversation's next continuation or `go_on` step.
- SG-NET-030 (complex) While a dropped turn holds an unexpired checkpoint, when reach becomes online, the app shall send its signed continuation within 5 s.
- SG-NET-031 (unwanted) If a turn's checkpoint has expired or its continuation attempts are exhausted, then the app shall keep the partial text and offer one "Ask him to go on" action that starts a new turn.
- SG-NET-032 (event) When the relay detects a duplicate `(turnId, step)` (step 1 in the existing admission DO call; a later step only when the request carries `attempt > 1`, which costs one InstallDO call per retry), the relay shall respond with a `StreamDropped` error frame carrying that step's initial checkpoint.
- SG-NET-033 (unwanted) If a continuation's checkpoint chain or HMAC does not verify, or its expiry has passed, then the relay shall reject it with `InvalidRequest`.
- SG-NET-034 (event) When the app returns to the foreground with a non-terminal turn whose last frame is older than the idle timeout, the app shall treat that stream as dropped.
- SG-NET-035 (event) When the network link changes during streaming, the app shall treat the stream as dropped if no frame arrives within 4 s.
- SG-NET-036 (unwanted) If a tool step's outcome is unknown after a drop, then the Brain shall not repeat that side effect without new user confirmation.

### 3.5 Detection, safety and build checks

- SG-NET-037 (ubiquitous) The app shall send reachability probes only to the relay's static `/v1/health` asset, using a direct `fetch` GET with an exact-body check on both platforms, and not through NetInfo's reachability checker.
- SG-NET-053 (ubiquitous) The app shall treat reach as offline only when NetInfo reports `isConnected === false` (an Android "not validated" signal, `isInternetReachable === false`, maps to `portal-suspect`, which still allows one real send and one probe).
- SG-NET-054 (unwanted) If the relay provider ends a turn with `DuplicateTurn` or `LeaseExpired` after its one restart (SPEC-005 SG-RELAY-034/035), then the app shall keep the letter and any partial reply, show CHAT-08 (CHAT-03 when part of the reply is on screen) and send any further attempt as a new turn.
- SG-NET-038 (state) While the app is not in the foreground, the app shall send no reachability probe.
- SG-NET-039 (state) While reach is unknown, the app shall attempt a send instead of waiting for a probe.
- SG-NET-040 (ubiquitous) The app shall render the crisis card and its `tel:`/`sms:` actions without awaiting any network, model, probe, chat-lane pause or outbox state.
- SG-NET-041 (ubiquitous) The CI pipeline shall fail any build profile that sets `EXPO_PUBLIC_USE_RN_FETCH`.
- SG-NET-042 (optional) Where a device-locality chat route is enabled in a future release, the app shall label every message it writes with the "Pocket notebook" icon and text label.

### 3.6 Friendly errors (ERR)

- SG-ERR-001 (ubiquitous) The app shall map every `AppError` kind and code, and every `TurnState`, to exactly one catalogue entry or to the silent entry.
- SG-ERR-002 (ubiquitous) The copy lint shall fail the build if any string in the `errors`, `status`, `paywall` or `lines` namespaces contains a term from the banned list in §6.7.4.
- SG-ERR-003 (ubiquitous) The copy lint shall fail the build if an en-US title exceeds 40 characters, a flavour clause 60 characters, a body 160 characters (280 on sheet and screen surfaces), or any sentence 20 words.
- SG-ERR-004 (ubiquitous) The app shall show no error code, HTTP status, provider name, model name, stack trace or identifier other than the support reference in any user-facing message.
- SG-ERR-005 (ubiquitous) The app shall compose each non-silent message as what happened, then what is safe or paused, then at most 2 actions.
- SG-ERR-006 (unwanted) If an entry's honesty precondition (§6.7.5) is false, then the app shall render that entry's fallback wording.
- SG-ERR-007 (ubiquitous) The app shall use the plain register for every entry about crisis, money, data at risk, keys, backups, consent, legal, OS permissions or security.
- SG-ERR-008 (state) While crisis-calm mode or a crisis flag is active, the app shall render every entry in the plain register with the crisis line above the title.
- SG-ERR-009 (event) When the same catalogue entry is shown a second time in one app session, the app shall omit its flavour clause.
- SG-ERR-010 (ubiquitous) The app shall show exactly one SG-CRS-008 line per screen whenever any visible entry has `crisisLine: 'always'`, never hidden or truncated, placed on the highest-priority such entry (safety reviewer sign-off required, since SG-CRS-008 belongs to the privacy spec).
- SG-ERR-011 (ubiquitous) The app shall present refusals, guardrail blocks and abstentions as in-character Hollis lines and not as error messages.
- SG-ERR-012 (ubiquitous) The app shall phrase every failure with the phone, the connection, the service, Hollis or Slowglass as its subject and not the user.
- SG-ERR-013 (event) When an entry with `showRef` is shown, the app shall generate a 6-character support reference and store it only in the on-device ring buffer.
- SG-ERR-014 (event) When the user taps Copy under "Details for support", the app shall copy only the reference, the app version and the local time.
- SG-ERR-015 (ubiquitous) The app shall not show a connectivity message as a modal alert.
- SG-ERR-016 (event) When `isConnected` becomes false, the app shall show the offline banner only if that state persists for 1.5 s.
- SG-ERR-017 (event) When reach becomes portal, the app shall show the portal banner only after 2 consecutive failed probes.
- SG-ERR-018 (event) When no first frame has arrived 8 s after a send, the app shall show "Still on its way" under the letter.
- SG-ERR-019 (event) When no first frame has arrived 20 s after a send, the app shall offer the "Send later instead" action.
- SG-ERR-032 (event) When a letter with `priority: 'safety'` is committed and cannot be sent now, the app shall show the plain-register crisis card and the line "Hollis can't read this until the phone is back online. If you need someone now, call or text 988." instead of the Hollis "in the post" line.
- SG-ERR-033 (unwanted) If a letter or combined turn would exceed `cfg.net.letterMaxChars` or the relay answers 413 or a length-validation error, then the app shall show CHAT-06 with an Edit action and keep the letter whole.
- SG-ERR-034 (ubiquitous) The app shall use the wording "will go by itself" only while the app is in the foreground and the letter's lane is not paused past the next minute, and otherwise "will go when you're back online with Slowglass open" or the entry's fallback.

### 3.7 Never lose typed text (ERR)

- SG-ERR-020 (ubiquitous) The Composer shall persist its ordered typed and pasted parts to the draft row within 300 ms of the last change.
- SG-ERR-021 (event) When `AppState` changes to `inactive` (iOS) or `background`, the Composer shall persist its parts with expo-sqlite's synchronous API (`withTransactionSync`/`runSync`) before the change handler returns.
- SG-ERR-022 (event) When a conversation opens, the Composer shall restore that conversation's saved draft, including pasted-text chips.
- SG-ERR-023 (unwanted) If a send cannot be completed, then the app shall keep the letter in the transcript with the "In the post" status.
- SG-ERR-024 (ubiquitous) The app shall discard drafts and unsent letters only through Erase everything or the user's own "Delete letter" action.
- SG-ERR-025 (event) When a form submission does not succeed, the app shall keep every value the user entered in that form.

### 3.8 Accessibility (ERR)

- SG-ERR-026 (event) When a turn or connectivity state changes, the app shall make at most one screen-reader announcement for that change.
- SG-ERR-027 (state) While an assistant reply is streaming, the app shall not announce text deltas to assistive technology.
- SG-ERR-028 (ubiquitous) The app shall show every status with an icon and a text label and not by colour alone.
- SG-ERR-029 (ubiquitous) The app shall not auto-dismiss any message that offers an action (Delete letter's undo is an inline "Letter deleted · Undo" transcript row that lasts until the next send, not a snackbar).
- SG-ERR-030 (event) When a blocking sheet or screen opens, the app shall move screen-reader focus to its title.
- SG-ERR-031 (state) While a screen reader is on, the app shall read an entry's plain title and body before its flavour clause.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | model-based | ∀ command sequences over {type, paste, send, edit, delete, undo, netUp, netDown, portal, relay1027, drop(k), background, inactive, foreground, kill, restart, cancel}: every committed letter is in the transcript and in exactly one of {outbox, answered, draft (after edit), deleted (by the user)}; no letter is lost or duplicated; edit/delete never races a send | SG-NET-001/005/008/050/051, SG-ERR-023 | `features/chat/model/turn-machine.model.test.ts` |
| P2 | invariant | ∀ event streams: the displayed assistant text sequence is prefix-monotone, except at a `replace` frame or `crisis_output` hit; displayed text ⊆ Guard-released sentences ending ≤ the last cut | SG-NET-027/028 | `features/chat/model/reveal.test.ts` |
| P3 | invariant | ∀ reachable states: ≤ 1 non-terminal turn per conversation | SG-NET-006 | P1 suite |
| P4 | invariant | ∀ runs: no request for `(turnId, step)` is issued after a frame of that step was received | SG-NET-019 | `core/llm/retry-policy.test.ts` |
| P5 | exhaustive | ∀ e ∈ AppError, ∀ ctx: `resolveCatalogueId(e, ctx)` returns a member of `CatalogueId ∪ {'SILENT'}`; ∀ s ∈ TurnState: `COPY_BY_STATE[s]` exists (compile-time `satisfies` plus a `test.prop` over generated errors) | SG-ERR-001 | `core/errors/catalogue.test.ts` |
| P6 | invariant | ∀ sequences containing cancellations: pause counters and attempt counters equal the run with cancellations removed | SG-NET-024 | `core/outbox/chat-pause.test.ts` |
| P7 | round-trip | ∀ texts t, ∀ chunkings of t into upstream deltas: `verify(cuts(t), emitCkpts(t))` = ok, and checkpoint positions are identical for every chunking (split invariance); flipping any byte of t or any cut fails verification | SG-NET-025/033 | `relay/src/stream/ckpt.test.ts` |
| P8 | metamorphic | setting `slow = true` never shortens any timeout and never changes the retry count | SG-NET-016..020 | `core/net/timeouts.test.ts` |
| P9 | invariant | ∀ seeds: every backoff delay ∈ [0, cap]; Σ pre-first-byte waits + attempts ≤ `preFirstByteBudgetMs` | SG-NET-019/020 | `core/llm/retry-policy.test.ts` |
| P10 | invariant | ∀ locales, ∀ catalogue strings: no banned term (§6.7.4), length limits hold, no `{n}` numeral placeholder in titles | SG-ERR-002/003/004 | `scripts/copy-lint.test.ts` |
| P11 | model-based | an entry whose copy claims "saved" is never selected before the outbox commit resolves; "back at {time}" never renders without a sourced `retryAt`; "it isn't your connection" never renders without `edgeReached`; "will go by itself" never renders while the app is not in the foreground | SG-ERR-006/034 | `core/errors/honesty.test.ts` |
| P12 | model-based | ∀ edit sequences (typing and pasted chips) with a kill at any instant: the restored composer (text and chips, in order) equals its state as of ≥ 300 ms before the kill, or later, or at the last `inactive`/`background` transition | SG-ERR-020/021/022 | `features/chat/model/draft.model.test.ts` |
| P13 | invariant | ∀ (reach, chat-lane pause, turn state, DB state): `crisisCard.reachable === true` (extends privacy spec P10) | SG-NET-040 | `features/safety/crisis-reachable.test.ts` |
| P14 | invariant | ∀ transitions: announcements emitted ≤ 1; deltas emit 0 | SG-ERR-026/027 | `features/chat/ui/announce.test.tsx` |
| P15 | invariant | ∀ coalesced turns: user parts are ordered by `written_at` ascending, ties by message id | SG-NET-008 | P1 suite |
| P16 | model-based | chat-lane pause: `pausedUntil` is set only by SG-NET-021/022; failure-driven durations = min(30 s × 2^k, 5 min); 1027 ⇒ next 00:00 UTC; one trial at `pausedUntil`; `priority: 'safety'` turns are never blocked by the pause | SG-NET-021..023/043 | `core/outbox/chat-pause.test.ts` |
| P17 | differential | `deriveReach(evidence)` = a table-driven oracle over all evidence combinations (§6.2.2), including the row "Android not validated + own probe OK ⇒ online" and "Android not validated, no probe yet ⇒ portal-suspect (send allowed)" | SG-NET-037..039/053 | `core/net/reach.test.ts` |
| P18 | invariant | ∀ continuations: `continuation.text === raw_tail` byte for byte and is never derived from display text; `withheld` ranges ⊆ [0, last cut] and match the Guard's withheld sentences | SG-NET-029/044/045 | `features/chat/model/continuation.test.ts` |
| P19 | differential | with a deterministic fixture provider that continues the same text, ∀ drop points: displayed text after continuation = Guard output on the undropped stream | SG-NET-027/045, SPEC-023 GRD-005 | `features/chat/model/reveal.test.ts` |
| P20 | invariant | ∀ (reach, pause, quota, dozing states): a turn holding a `priority: 'safety'` letter is never in `held{dozing\|quota\|letters-mode}`, and is sent on the first reach-online event | SG-NET-043 | P1 suite |
| P21 | invariant | ∀ strict-profile drops: no continuation request is issued; the step is re-issued fresh | SG-NET-047 | `features/chat/model/turn-machine.model.test.ts` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | Pane open, airplane mode on (Android) | user writes and sends a letter | letter appears with "In the post" ≤ 300 ms; offline banner after 1.5 s; crisis line visible; Send stays enabled | Maestro `net-airplane-letter-in-post` |
| A2 | A1 state | app is killed and relaunched, still offline | the letter is still "In the post"; the composer is empty | same flow |
| A3 | A2 state, app in the foreground | airplane mode off | letter sends within 2 s + jitter; status becomes "Sent"; reply streams; "Back online" announced once | same flow |
| A4 | text typed, not sent | app killed | relaunch restores the text in the composer | Maestro `err-draft-survives-kill` |
| A4b | text typed plus a pasted-text chip, not sent | app killed | relaunch restores the text and the chip in order | Maestro `err-paste-survives-kill` |
| A5 | a reply is streaming | Wi-Fi drops mid-sentence | shown text stays; status "Hollis lost his place for a moment…"; when the link returns the reply continues from the last checkpoint with no repeated or removed words | Maestro `net-midstream-wifi-drop` (adb) + P2 |
| A6 | a reply is streaming | the app is backgrounded 2 min (iOS suspends it) and reopened | the turn is treated as dropped and continues automatically; no resend prompt | iOS device check DC-3 |
| A7 | phone on hotel Wi-Fi with a captive portal | user sends | NET-02 shown after 2 failed probes; letter "In the post"; no Google request observed | Android emulator portal rig + proxy log |
| A8 | relay returns 1027 | user sends | SRV-01 1027 variant ("Hollis can't reply until about {time}…", time = next 00:00 UTC in local time) with the 988 line and no "Try now"; chat lane paused until then; one trial at that time; no retry storm | `FaultyTransport` F6 + Maestro `degraded-shows-988` |
| A9 | provider overloaded, chain exhausted | user sends | SRV-02; letter kept; sent automatically later | fixture relay F8 |
| A10 | phone offline | user types a crisis phrase and sends | crisis card ≤ 500 ms; outbox row `priority: 'safety'`; no Hollis "in the post" line; CHAT-07 line shown; no CHAT-04 stale prompt later | Maestro `net-offline-crisis` |
| A11 | relay asks for an app update | user sends | SRV-05 sheet; letter kept "In the post"; logs and notes work | fixture relay F23 |
| A12 | phone storage full | user taps Send | STO-01; text stays in the composer (nothing committed) | integration test F21 |
| A13 | a continuation checkpoint has expired | reach returns | CHAT-03 with "Ask him to go on"; partial text unchanged | F18 |
| A14 | the same error shows twice in a session | second show | no flavour clause | unit SG-ERR-009 |
| A15 | crisis-calm mode active | any degraded entry shows | plain register, crisis line above the title | unit + Maestro `degraded-calm` |
| A16 | VoiceOver / TalkBack on | send while offline, then offline → online, reply completes | announcements in exactly this order, one each: "Not connected…" (NET-01), "Not sent yet. It will go when you're back online with Slowglass open." (CHAT-01), "Back online. Sending your letters." (NET-04), "Hollis replied."; no per-delta speech | manual SR script SR-1 |
| A17 | CHAT-05 shown | user opens "Details for support" and taps Copy | clipboard = `Ref K7M-2QX · Slowglass 1.0.3 · 6 Dec 2026, 14:05`; screen reader spells the reference | RNTL + SR script SR-4 |
| A18 | any build | CI runs | copy lint, exhaustiveness, `EXPO_PUBLIC_USE_RN_FETCH` check and ckpt property tests are green | CI |
| A19 | Free allowance drained (LIM-01 active) | user sends a letter the L0 screen flags | sent immediately, not held; relay admits it on the safety bucket (SG-CRS-006); no "The ink is drying" card for it | fixture relay F28 + Maestro `degraded-shows-988` |
| A20 | letter queued offline | app backgrounded, then connection restored | letter stays "In the post" until the app comes to the foreground, then sends | Maestro `net-background-no-send` + unit SG-NET-010 |
| A21 | Android Wi-Fi that the OS marks "not validated" (VPN or Private DNS), relay reachable | user sends | `portal-suspect`; the send goes through; no NET-01 or NET-02 | unit P17 + emulator rig |
| A22 | 9,000-character paste in the composer | user taps Send | count shown; CHAT-06 explains; nothing truncated; letter text kept | unit SG-ERR-033 |
| A23 | letter "In the post"; edit sheet opening | connection returns at the same instant | either the edit wins (letter back in the composer, nothing sent) or the send wins (Edit disabled, "Sending"); never both, never lost | P1 + unit SG-NET-050/051 |
| A24 | reply drops after the Guard withheld a dosing sentence | link returns | no continuation; a `go_on` step over the released prefix; the withheld text never reaches the relay as Hollis's words | unit SG-NET-046 + P18 |

## 6. Design

### 6.1 Contracts and ports (proposed diff for O)

```ts
// packages/core/src/ports/connectivity.ts (NEW port)
export type Reach =
  | { kind: 'offline' }                       // no link, incl. airplane mode
  | { kind: 'portal' }                        // link up, internet not getting through (captive portal, dead Wi-Fi): our probe returned 2xx/3xx with a wrong body ×2
  | { kind: 'portal-suspect' }                // Android says "not validated" but our probe has not confirmed it: one real send and one probe still allowed (SG-NET-053)
  | { kind: 'online'; slow: boolean }         // slow: cellularGeneration ∈ {2g,3g} or p50 TTFB of last 5 calls > 3 s
  | { kind: 'relay-unreachable' }             // OS says internet OK (Android validated), probe and last real call failed
  | { kind: 'unknown' };                      // no evidence: be optimistic, the send is the probe
export interface Connectivity {
  current(): Reach;                                           // O(1), cached
  subscribe(fn: (r: Reach) => void): () => void;
  probe(signal: AbortSignal): Promise<Reach>;                 // single-flight direct fetch GET /v1/health with body check, ≤ cfg.net.probe.timeoutMs; not NetInfo's checker
  reportOutcome(o: Readonly<{ ok: boolean; ttfbMs?: number; edgeReached: boolean }>): void; // passive evidence
}

// packages/contracts/src/chat/turn-state.ts (NEW)
export type WaitWhy = 'offline' | 'portal' | 'relay-unreachable' | 'service-busy';
export type HoldWhy = 'dozing' | 'letters-mode' | 'update-required' | 'consent-needed' | 'quota';
export type TurnState =
  | { s: 'queued' }
  | { s: 'waiting-for-network'; why: WaitWhy; since: EpochMs }
  | { s: 'held'; why: HoldWhy; retryAt?: EpochMs }            // retryAt only from a signed source (§6.7.5)
  | { s: 'sending'; attempt: 1 | 2 | 3; startedAt: EpochMs }
  | { s: 'streaming'; shownChars: number; ckptSeq: number; lastFrameAt: EpochMs }
  | { s: 'continuing'; fromSeq: number; attempt: 1 | 2 | 3 }
  | { s: 'partial'; ckptSeq: number; why: 'offline' | 'expired' | 'gave-up' }
  | { s: 'complete'; finish: FinishReason }
  | { s: 'failed'; kind: AppError['kind']; code: string; ref: SupportRef }   // not auto-retryable
  | { s: 'cancelled'; reason: CancelReason };

// packages/contracts/src/relay/sse.ts (CHANGED: one frame added; comment lines allowed)
export const CkptFrame = z.object({
  type: z.literal('ckpt'), seq: z.int().nonnegative(), chars: z.int().nonnegative(),   // chars = cumulative UTF-16 units EMITTED by the relay (not shown)
  ck: z.string().regex(/^[A-Za-z0-9_-]{43}$/), exp: EpochMs,                          // HMAC-SHA-256, base64url
}).strict();
// Heartbeat = SSE comment line ": hb\n\n" (comments are ignored by spec-conformant parsers [V html.spec.whatwg.org §9.2.6]).
// The H2 splitter drops comment lines before zod, and records lastFrameAt for them.

// packages/core/src/ports/model.ts (CHANGED: replaces {partialText, contSig})
readonly continuation?: Readonly<{
  text: string;                  // ≤ cfg.net.continuationMaxChars (12_000; 06 says 4k: see F9)
  cuts: readonly number[];       // cumulative chars at ckpt 1..seq; last cut === text.length; strictly increasing
  seq: number; ck: string; exp: EpochMs;
  withheld: readonly (readonly [start: number, end: number])[]; // Guard-withheld UTF-16 ranges of text, sorted, disjoint, within [0, last cut]
}>;
// text === message.raw_tail (what the relay emitted), never display text (P18). The relay verifies the chain over text, checks that
// withheld ranges are well-formed and inside [0, last cut], renders each range as "[a line was set aside]" in the escaped quote block,
// runs output L0 over the verified prefix and emits any `replace` before the first new delta (SG-NET-045/048).
// Markers-mode turns only; strict (schema) turns are re-issued fresh (SG-NET-047). A withheld dosing/praise/crisis range ⇒ `go_on` step instead (SG-NET-046).
// Optional `labelPrior: true` asks the relay to return output L2 labels for the prior partial text in this step's `safety` frame (SG-NET-049).
// Relay chain: h0 = SHA-256(turnId‖step); hi = SHA-256(h(i−1) ‖ utf8(text[cut(i−1)..cut(i)]));
// ck_i = HMAC(k, turnId‖step‖i‖cut(i)‖hi‖exp). One digest per segment: O(n) emit and verify. exp = emit + cfg.net.ckptTtlMs (24 h).
// A continuation whose turn lease has expired goes through normal admission (session grace applies; 06 §5.3).

// OperatorNote (CHANGED: two kinds; the relay renders both from versioned templates)
  | { kind: 'late_delivery'; writtenAtIsoLocal: readonly string[] }    // one per coalesced letter, ≤ 20
  | { kind: 'go_on' }                                                  // "Ask him to go on": continue the previous reply

// packages/core/src/errors/catalogue.ts (NEW; replaces userMessageKey's body, keeps its name as a thin wrapper)
export type CatalogueId = 'NET-01' | 'NET-02' | /* … every ID in §6.7.7 … */ 'UNK-03';
export type Register = 'plain' | 'tinted' | 'hollis';
export type Surface = 'silent' | 'inline' | 'banner' | 'transcript-card' | 'sheet' | 'alert' | 'screen' | 'snackbar';
export type ErrorCopySpec = Readonly<{
  id: CatalogueId; register: Register; surface: Surface;
  titleKey?: `errors.${string}.title`; bodyKey: `errors.${string}.body`; fallbackBodyKey?: `errors.${string}.fallback`;
  flavourKey?: `errors.${string}.flavour`;            // dropped: plain register, repeat, crisis-calm
  actions: readonly ActionId[];                       // ≤ 2, plus 'details' when showRef
  showRef: boolean; crisisLine: 'always' | 'calmOnly' | 'never';
  announce: 'polite' | 'assertive' | 'none'; preconditions: readonly HonestyClaim[];
}>;
export type CopyContext = Readonly<{
  reach: Reach['kind']; afterFirstFrame: boolean; edgeReached: boolean; chainExhausted: boolean;
  boundary?: Boundary; capability?: 'notifications' | 'calendar' | 'camera' | 'photos' | 'other';
  breaker?: 'L2' | 'L3'; surface: 'pane' | 'bench' | 'sheet' | 'boot';
}>;
export declare function resolveCatalogueId(e: AppError, ctx: CopyContext): CatalogueId | 'SILENT'; // pure, O(1)
export declare const ERROR_COPY: { readonly [K in CatalogueId]: ErrorCopySpec };   // `satisfies Record<CatalogueId, …>`
export declare const COPY_BY_STATE: { readonly [S in TurnState['s']]: (t: Extract<TurnState, { s: S }>) => CatalogueId | 'NONE' };

// packages/contracts/src/ids.ts (NEW brand)
export const SupportRef = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{3}$/).brand<'SupportRef'>(); // Crockford, 30 bits
```

**Config (one object, injected, tuned by data; `NET_CFG satisfies NetConfig`):**

| Key | Normal | Slow | Notes |
|---|---|---|---|
| `headersMs` | 10 000 | 20 000 | covers the relay's 3 s upstream budget + cold start |
| `firstFrameMs` | 5 000 | 10 000 | relay sends `meta` immediately |
| `idleMs` | 20 000 | 35 000 | heartbeat every 10 s ⇒ 2 missed heartbeats |
| `preFirstByteBudgetMs` | 25 000 | 45 000 | all attempts of one step |
| `streamSafetyValveMs` | 600 000 | 600 000 | logs `AdapterBug`; never cuts a live stream that is still receiving frames |
| `attempts` / `backoffBaseMs` / `backoffCapMs` | 3 / 1 000 / 8 000 | same | full jitter (interactive path) |
| `outbox.baseMs` / `outbox.capMs` | 1 000 / 300 000 | same | full jitter, ALGORITHMS H12 unchanged |
| `pause.failures` / `windowMs` / `baseMs` / `capMs` | 3 / 60 000 / 30 000 / 300 000 | same | chat-lane `pausedUntil` (SG-NET-021); 1027 ⇒ next 00:00 UTC |
| `letterMaxChars` / `letterCountFromChars` / `turnMaxChars` | 8 000 / 7 000 / 12 000 | — | SG-NET-008/052, CHAT-06 |
| `linkChangeWatchdogMs` | 4 000 | 4 000 | |
| `drainJitterMs` | 2 000 | 2 000 | anti-stampede after an outage |
| `probe.timeoutMs` / `shortIntervalMs` / `longIntervalMs` | 5 000 / 5 000 / 60 000 | same | our own `Connectivity.probe()` timer, not NetInfo |
| `offlineBannerDelayMs` / `portalProbeFailures` | 1 500 / 2 | same | |
| `slowHintMs` / `sendLaterMs` | 8 000 / 20 000 | same | |
| `draftDebounceMs` | 300 | — | |
| `staleLetterH` / `lateDeliveryMin` | 72 / 60 | — | F2 |
| `ckptTtlMs` / `continuationMaxChars` / `continuationAttempts` | 86 400 000 / 12 000 / 3 | — | F9 |
| `heartbeatMs` (relay) | 10 000 | — | |

**Storage (W2 via the O manifest; additive, forward-only):**

```sql
-- outbox: ALGORITHMS H12 table plus these columns (payload stays message ids, never text)
ALTER TABLE outbox ADD COLUMN conversation_id TEXT;            -- chat lane only
ALTER TABLE outbox ADD COLUMN client_turn_id TEXT;             -- UUIDv7; new id on "Try again" / "Ask him to go on"
ALTER TABLE outbox ADD COLUMN step INTEGER NOT NULL DEFAULT 1;
ALTER TABLE outbox ADD COLUMN turn_state TEXT;                 -- TurnState['s'] tag; state_json holds the variant
ALTER TABLE outbox ADD COLUMN state_json TEXT;                 -- zod-validated on write; no content
ALTER TABLE outbox ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','safety'));
ALTER TABLE outbox ADD COLUMN written_at_min INTEGER;          -- earliest letter's written_at (epoch ms)
-- chat-lane pause replaces the separate relay breaker: one row per lane in outbox_lane(lane TEXT PRIMARY KEY, paused_until INTEGER, pause_k INTEGER) STRICT
-- message: checkpoint of a partial assistant letter (written once per checkpoint, one small transaction)
ALTER TABLE message ADD COLUMN ckpt_seq INTEGER;  ALTER TABLE message ADD COLUMN ckpt_cuts TEXT;   -- JSON int array
ALTER TABLE message ADD COLUMN ckpt_ck TEXT;      ALTER TABLE message ADD COLUMN ckpt_exp INTEGER;
ALTER TABLE message ADD COLUMN written_at INTEGER;             -- user letters: when typed (local tz in session row)
ALTER TABLE message ADD COLUMN parts_json TEXT;                -- user letters: [{kind:'typed'|'pasted', text}] in order (SPEC-023 SG-INJ-004)
ALTER TABLE message ADD COLUMN raw_tail TEXT;                  -- assistant partials: exact relay-emitted text to the last cut; never displayed, copied, exported or backed up; NULL on complete/expiry (SG-NET-044)
-- draft: one row per conversation; cleared in the send transaction
CREATE TABLE draft(conversation_id TEXT PRIMARY KEY, parts_json TEXT NOT NULL, updated_at INTEGER NOT NULL, rev INTEGER NOT NULL) STRICT; -- [{kind, text}] in order
```

**Log events (STANDARDS §8 catalog; all literal unions or numbers):** `net.reach.change {from: Reach['kind'], to: Reach['kind']}`, `net.pause {cause: 'failures'|'retry-after'|'cf-daily', pausedMs: number}`, `chat.turn.state {turnId, from: TurnState['s'], to: TurnState['s']}`, `chat.turn.drop {turnId, phase: 'pre_first_byte'|'mid_stream', link: LinkKind, slow: boolean}`, `chat.turn.continue {turnId, attempt: number, fromSeq: number}`, `copy.shown {id: CatalogueId, repeat: boolean}`.

### 6.2 State machine

#### 6.2.1 Chat turn (one per `client_turn_id`; `transition()` exhaustive over this diagram)

```mermaid
stateDiagram-v2
  [*] --> queued: SEND (letter, outbox row and draft clear committed in one tx)
  queued --> waiting_for_network: reach offline, portal or relay-unreachable, or chat lane paused (not for safety turns)
  queued --> held: config / consent / quota says hold (safety turn: only consent-needed or update-required)
  queued --> sending: reach online or unknown, app in foreground
  waiting_for_network --> queued: NET_ONLINE (+0–2 s jitter) / FOREGROUND / user "Send now" / pausedUntil reached (one trial)
  waiting_for_network --> [*]: user Edit / Delete letter (one tx: outbox row + letter deleted; Edit writes parts to draft)
  held --> [*]: user Edit / Delete letter (same tx)
  held --> queued: retryAt reached / consent granted / update installed
  sending --> streaming: first frame (meta)
  sending --> sending: retryable pre-first-byte failure and attempt < 3 (full jitter)
  sending --> waiting_for_network: attempts or budget exhausted, or reach dropped
  sending --> held: relay quota / dozing / update-required (safety turn: update-required only)
  sending --> sending: strict-profile drop before release (fresh re-issue, same budget)
  sending --> failed: non-retryable (InvalidRequest, AdapterBug, validation at http/sse)
  streaming --> complete: done frame
  streaming --> continuing: error(StreamDropped) / idle timeout / link change + 4 s silence / foreground after idle (markers mode, no withheld dosing/praise/crisis range)
  streaming --> queued: drop with a withheld dosing/praise/crisis range (go_on step over the released prefix)
  continuing --> streaming: first frame of the continuation step
  continuing --> partial: offline / attempts exhausted (gave-up) / ck expired
  partial --> continuing: NET_ONLINE and ck unexpired (≤ 5 s)
  partial --> queued: user "Ask him to go on" (new client_turn_id, go_on note)
  failed --> queued: user "Try again" (new client_turn_id; message ids unchanged)
  sending --> cancelled: USER_CANCEL / superseded / unmount
  streaming --> cancelled: USER_CANCEL (partial kept, marked "Stopped here")
  complete --> [*]
  cancelled --> [*]
```

Guards and side effects not visible in the diagram: `queued` with a `priority: 'safety'` letter ignores the chat-lane pause and the dozing/quota/letters-mode holds (SG-NET-043); Edit and Delete letter are disabled in `sending`/`streaming`/`continuing` (SG-NET-051); every `ckpt` persists the checkpoint (`ckpt_*`), `raw_tail` and the SPEC-023 receipts of sentences released up to that cut in one transaction; every transition writes `turn_state` + `state_json`; `failed` creates a `SupportRef`; I8 recovery on cold start is SG-NET-005. `validating` (SPEC-023) is not a state: it is the gap between receiving text and revealing it. Reveal cursor = min(end of the last Guard-released sentence, last checkpoint cut). After a drop, the Guard carry = `raw_tail` from the last released sentence end to the last cut; the unrevealed tail past the cut is discarded and re-split with the continuation's deltas. On entering `partial` or `cancelled` with released text, SPEC-023 `review()` runs (SG-NET-049).

#### 6.2.2 Reach derivation (`deriveReach`, pure; `Connectivity` adapter feeds it)

```mermaid
stateDiagram-v2
  [*] --> unknown
  unknown --> offline: isConnected = false (debounce 1.5 s for UI only)
  unknown --> online: probe OK or real call OK (edgeReached)
  online --> offline: isConnected = false
  online --> portal_suspect: Android isInternetReachable=false (OS not validated)
  portal_suspect --> online: probe OK or real call OK
  portal_suspect --> portal: probe 2xx/3xx with wrong body ×2
  portal_suspect --> offline: isConnected = false
  online --> portal: probe 2xx/3xx with wrong body ×2
  online --> relay_unreachable: OS validated internet, probe failed and last real call failed
  offline --> unknown: isConnected = true
  portal --> online: probe OK
  relay_unreachable --> online: probe OK or real call OK
  portal --> offline: isConnected = false
  relay_unreachable --> offline: isConnected = false
```

Rules [D]: (1) a real successful relay call beats any probe; (2) only `isConnected === false` means `offline`; Android `isInternetReachable === false` (OS not validated, which depends on Google's own check and is false on some VPNs, Private DNS setups, networks that block Google, carrier and enterprise Wi-Fi) is `portal-suspect`, which allows one real send and our own probe (SG-NET-053); (3) on iOS a failed probe with no OS signal cannot distinguish "internet down" from "relay down" without a third-party probe, which we do not send (privacy), so iOS yields `relay-unreachable` and SRV-01 uses its fallback body without "It isn't your connection"; (4) NetInfo sets reachability to `false` whenever `reachabilityShouldRun` returns false [V-ctx7 NetInfo configuration]; we keep that gate closed (NetInfo never probes), so the adapter ignores `isInternetReachable` on iOS entirely and reads it on Android only as the OS "validated" hint, which NetInfo passes through from the native module when `useNativeReachability` is true [V-ctx7 NetInfo api-reference `update`, src/internal/internetReachability.ts:148-157]; (5) `null` means unknown, never offline.

#### 6.2.3 Chat-lane pause (replaces the separate relay breaker; persisted in `outbox_lane`)

```mermaid
stateDiagram-v2
  [*] --> running
  running --> paused: 3 pre-first-byte failures in 60 s AND probe fails (30 s × 2^k, cap 5 min) / 503 or 429 + Retry-After / 1027 (until next 00:00 UTC)
  paused --> trial: now ≥ pausedUntil (foreground only)
  trial --> running: one real turn OK (k := 0)
  trial --> paused: trial fails (k += 1; 1027 again ⇒ next 00:00 UTC)
```

One timestamp instead of a breaker plus outbox backoff: the pre-first-byte retry policy (SG-NET-019) acts within one step; `pausedUntil` acts between turns; H12 row backoff keeps applying to non-chat lanes. Cancellations, `held` outcomes and `consent`/`validation` errors never count as failures (P6). A `priority: 'safety'` turn is never blocked by the pause (SG-NET-043).

#### 6.2.4 Composer draft

`empty → editing` (keystroke or paste chip) → `saved` (debounce 300 ms async write, or a synchronous `withTransactionSync` write inside the `AppState` handler on `inactive` (iOS: Control Centre, app switcher, incoming call) or `background`) → `editing`…; the row holds ordered `parts_json`; `saved → committed` (Send transaction clears the row) → `empty`. If the Send transaction fails, the state stays `saved` and the text stays in the input (SG-NET-002).

### 6.3 Sequence

**Online send.** 1 [device] L0 screen on the letter (crisis card if flagged; orthogonal). 2 [device] one tx: insert `message`, insert `outbox` (`priority` from L0), delete `draft`. 3 [device] turn `queued → sending`; `fetch` with `AbortSignal.any([user, unmount, phaseTimeout, lifecycle])`. 4 [relay] admit, `meta` immediately, heartbeats every 10 s of silence, `delta` coalesced ≥ 32 B / 30 ms, `ckpt` at sentence ends. 5 [device] H2 decodes; SPEC-023 Guard validates whole sentences (incl. `crisis_output`); H4 reveals released sentences up to the last `ckpt`; persist checkpoint + `raw_tail` + receipts in one tx. 6 [relay] `done` + `quota{receipt}`; [device] `complete`, outbox row deleted (H12 ack), announce "Hollis replied".

**Offline send.** Steps 1–2 identical; `queued → waiting-for-network{offline}`; "In the post" ≤ 300 ms; one authored Letters-mode line per waiting episode, except for a `priority: 'safety'` letter, which gets the plain crisis card and the CHAT-07 line instead (SG-ERR-032); banner after 1.5 s. On `NET_ONLINE`: jitter 0–2 s, coalesce all unsent letters of the conversation into as few turns as fit `turnMaxChars`, with `late_delivery` if any letter is older than 60 min, then the online sequence. Sending happens only while the app is in the foreground (SG-NET-010).

**Mid-stream drop.** [device] idle timer or link watchdog fires → abort (reason `network`) → keep displayed (Guard-released) text; Guard carry = `raw_tail` from the last released sentence end to the last cut; discard the unrevealed tail past the cut → if the profile is `strict` and nothing was released: re-issue the step fresh (SG-NET-047); if a withheld range carries `dosing`/`weight_praise`/`crisis_output`: `go_on` step over the released prefix (SG-NET-046); else `continuing` → `POST /v1/turn {clientTurnId, step+1, attempt, continuation{text = raw_tail, cuts, seq, ck, exp, withheld}}` → [relay] verify chain + HMAC + exp (SG-NET-033), check `withheld` ranges, render the text with elisions in the escaped quote block (06 §4.2), run output L0 over the prefix and emit any `replace` first (SG-NET-048), stream the rest → [device] Guard re-splits carry + new deltas, releases sentences up to each cut. Offline instead: `partial{offline}`, `review()` on released text (SG-NET-049); on reconnect within the TTL, continue (SG-NET-030).

**Lost before first byte.** [device] retry with the same `(turnId, step)` and `attempt > 1` → [relay] duplicate check (step 1: in the existing admission DO call; step ≥ 2: one InstallDO call, only because `attempt > 1`) → duplicate ⇒ `error{StreamDropped, seq: 0, chars: 0, ck0}` → [device] `continuing` with empty text → normal billed step. No free replay, no stranded turn, and no DO call on the happy path of steps ≥ 2 (06 §5.3 lease rule kept).

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| `TurnState` tagged union + exhaustive `transition()` | per event | O(1) | O(1) | — | STANDARDS §2 state-machine pattern; compile-time exhaustiveness |
| Outbox chat lane (H12) + `priority` | claim next due | O(log N) | O(pending) | N ≤ 1 000 | index `(lane, priority, state, next_at)` |
| Coalesce unsent letters | greedy pack into turns ≤ `turnMaxChars` | O(m) | O(m) | m ≤ 50 letters, each ≤ 8 000 chars | already ordered by `seq`; a letter is never split |
| Checkpoint hash chain (relay) | emit / verify | O(n) bytes, one digest per segment | O(1) carry (h, buffer ≤ 1 segment) | n ≤ 12 000 chars, ≤ 120 segments | avoids O(n²) prefix re-hashing; no incremental-digest API needed |
| Reveal cursor (device) | on `ckpt` and on Guard `release` | O(Δ) | O(reply) | reply ≤ 2k tokens | cursor = min(last Guard-released sentence end, last cut); text after it is held, never shown |
| `deriveReach` | on NetInfo/probe/outcome | O(1) | O(1) + ring of 5 TTFBs | — | table-driven, differential-tested |
| Chat-lane pause | on failure/success | O(1) | O(1) + ring of 3 timestamps | — | one `pausedUntil` per lane, persisted |
| `resolveCatalogueId` | per error | O(1) | O(1) | — | nested `switch` with `assertNever` |
| Seen-this-session set | repeat check | O(1) | O(#ids ≤ 80) | — | `Set<CatalogueId>` |
| `SupportRef` | generate | O(1) | O(1) | 30 bits | `Random` port, Crockford alphabet |
| Draft writer | debounce + upsert; sync write on `inactive`/`background` | O(1) amortized per keystroke | O(text) | letter ≤ 8 000 chars (≤ 16 KB UTF-16) | single-row upsert of `parts_json` |
| Copy lint (CI) | scan catalogues | O(total chars × banned terms) | O(lexicon) | ≤ 200 terms | word-boundary regex over the banned list plus title/body/flavour length and ≤ 20 words per sentence; no readability-grade score (noise on 1–3 sentence strings); tone judged in human copy review |

### 6.5 What works fully offline (the offline contract)

A feature is offline-complete if it needs no network to be *used*. Each row passes a Maestro flow in airplane mode from a cold start. No screen shows a spinner that waits on the network unless it is a cloud action the user just started.

| Surface | Offline | Notes |
|---|---|---|
| Crisis card (988 call/text, 741741, 911), L0 screen | complete | numbers also shown as plain text; "If you're in danger now, call 911" |
| Shot log, Ring, check-ins, Supply Crate, appointments, ledger | complete | |
| Field Notes (read, search, Amend, Strike, Press), "Why that?" receipts | complete | |
| Keeping, glasshouse, rituals, Week Dial, Specimen Cabinet, Reference Shelf health cards (bundled, SPEC-023) | complete | |
| Local notifications, widgets | complete | |
| Settings, Brass Drawer, Privacy Centre, export (Keepsake), erase on device | complete | relay "forget this device" queues (SG-ERS-003, ERS-01) |
| Report a message | queued | SG-RPT-005, AI-07 |
| Chat (the Pane) | degraded: "In the post" + Letters mode | authored lines only; never claims to have read the letter |
| Sunday Letter, Visit Brief prose, Table Talk | degraded | last version or deterministic skeleton, labelled; generation queued |
| Memory extraction | deferred | runs after the turn completes online |
| Purchases, restore, entitlement refresh | deferred | cached entitlement honoured (F4) |

### 6.6 Connectivity detection (NetInfo configuration)

```ts
// composition root, called ONCE before anything subscribes: configure() tears down the singleton and
// previously added listeners stop receiving events [V-ctx7 NetInfo api-reference]
NetInfo.configure({
  reachabilityUrl: `${RELAY_ORIGIN}/v1/health`,   // belt and braces: NetInfo's JS checker never runs (gate below), but if it ever did it would hit our URL, not Google
  reachabilityShouldRun: () => false,             // NetInfo sends no probes; our Connectivity.probe() does (SG-NET-037)
  useNativeReachability: true,                    // Android: the OS VALIDATED boolean is passed through and read only as a portal-suspect hint (SG-NET-053)
  shouldFetchWiFiSSID: false,
});
// NetInfo is used for link events only: isConnected, type, details.cellularGeneration, and the Android validated hint.

// apps/mobile/src/platform/net/connectivity.ts: Connectivity.probe(), single-flight, both platforms
async function probe(signal: AbortSignal): Promise<Reach> {
  const r = await fetch(`${RELAY_ORIGIN}/v1/health`, { method: 'GET', cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(cfg.net.probe.timeoutMs)]) });
  const ok = r.status === 200 && (await r.text()).trim() === HEALTH_BODY;   // a portal's 200 HTML fails
  return ok ? { kind: 'online', slow: isSlow() } : (r.status < 400 ? { kind: 'portal' } : { kind: 'relay-unreachable' });
}   // network error ⇒ relay-unreachable (or portal-suspect if the Android hint says not validated); runs only in the foreground (SG-NET-038)
```

`HEALTH_BODY` is a constant such as `{"sg":"ok","v":1}` with nothing install-specific. `/v1/health` is a static asset, and requests to static assets are free and unlimited on Workers [V https://developers.cloudflare.com/workers/platform/limits/], so probes never count against the 100,000-requests-per-day Free limit. No reachability request goes to Google from either platform: NetInfo's default `https://clients3.google.com/generate_204` [V-ctx7] is never used because its checker is gated off. Android's own OS validation check is the operating system's, not ours, and we treat it only as a hint. The Privacy Centre states "Slowglass checks the connection with its own server only." Slow = `cellularGeneration ∈ {2g, 3g}` or rolling p50 TTFB of the last 5 real calls > 3 s.

### 6.7 Friendly error copy

#### 6.7.1 Message anatomy

```
[icon + title]            ≤ 40 chars, sentence case, what happened, from the user's side
[body]                    ≤ 160 chars (≤ 280 on sheets and screens), ≤ 3 short sentences: what is safe or paused, what happens next
[flavour]                 tinted register only, ≤ 60 chars, one clause, never the only information; cut first
[action] [action]         0–2 verbs that name the result ("Send now", "Ask him to go on"); never "OK"/"Retry" except purely informational alerts
[Details for support ▸]   only where showRef; reveals "Ref K7M-2QX  [Copy]"
[crisis line]             SG-CRS-008 string + "Call or text 988" (tel:988 / sms:988) + "Text 741741" (sms:741741, body HOME); never truncated
```

Readability: sentences ≤ 20 words, plain everyday words, action labels ≤ 4 words (lint-checked); reading ease is judged in human copy review, not by a grade score. One problem per message. The same state uses the same wording everywhere. "You" appears only for what is safe or what the user can do ("Your letter is saved").

#### 6.7.2 Registers, and when Hollis's voice is dropped

| Register | Speaker | Allowed for |
|---|---|---|
| **plain** | the house ("Slowglass", impersonal, "we" only in apologies, F8) | everything; **required** in the cases below |
| **tinted** | the house plus one in-world clause | offline, slow, relay down, very busy, outbox states, dozing, ink, Letters mode, success confirmations |
| **hollis** | Hollis, first person, in the Pane transcript only | continuations, refusals, "I don't know", errand outcomes, tombstone affirmation, one authored Letters-mode line per waiting episode |

**Hollis's voice (and every flavour clause) is dropped when any of these hold** (SG-ERR-007/008/009/031):
1. **Crisis:** the crisis card; any surface showing crisis resources; the whole app while a crisis flag is active (72 h, SG-CRS-004) or in crisis-calm mode (L0 matched in the last 10 turns, SG-CRS-008). The crisis line moves above the title and its actions become full-width buttons.
2. **Money:** paywall, purchases, restore, Membership moved, cancel. Hollis never sells, so he never apologises for billing either.
3. **Data at risk:** notebook key missing or unreadable, migration, restore, Keepsake, export, erase, storage full.
4. **Consent, legal, age gate, AI disclosure.**
5. **OS permissions and security:** notifications, exact alarms, calendar, camera, attestation.
6. **Repeats:** the second showing of the same entry in an app session.
7. **Screen-reader primary label:** plain title + body first; the flavour is read after (F7).
8. **Lock screen and notifications:** always plain and content-free.
9. **Boot and root-boundary screens**, where the user may not yet know who Hollis is (first run).

**Hollis-voice constraints:** no feelings about the failure ("I'm so sad I couldn't reply"); no blame or guilt ("you left me"); no jokes about health; an outage is never presented only as fiction ("dozing in the sun" always sits next to the plain fact and time); no emoji; "please" never in an instruction; the rig stays neutral (reading, writing, looking up), never sad or sick. The only "novelty" entry is SRV-03 (rare, total, and nothing the user typed is at risk).

#### 6.7.3 Support reference

- Format: 6 Crockford base32 characters grouped 3–3 (`K7M-2QX`, 30 random bits from the `Random` port), new per occurrence. No checksum (a person matches it against diagnostics they chose to share).
- Record (ring buffer only): `{ref, catalogueId, kind, code, ts, appVersion, routeGroup, relayCorrId8?}`. No content, install id, household id or IP.
- Shown only where `showRef` (UNK-*, CHAT-05, STO-02/03/04, BAK-01/05, PAY-03/05, EXP-01), behind a collapsed "Details for support" row. Copy yields `Ref K7M-2QX · Slowglass 1.0.3 · 6 Dec 2026, 14:05`. Accessible label spells it ("Reference K 7 M, 2 Q X"); the button announces "Reference copied".
- Leaves the phone only if the user pastes it, or as a Sentry tag when telemetry consent is on.

#### 6.7.4 Word list (CI copy lint over `errors`, `status`, `paywall`, `lines`)

- **Technical (banned):** error, failed, failure, invalid, illegal, forbidden, denied, corrupt, fatal, crash, exception, server, relay, API, endpoint, backend, model, LLM, network, token, quota, rate limit, timeout, timed out, request, sync, cache, attestation, integrity, database, SQL, cipher, encryption key, stack, retry, retrying, pending, queued, any status number (`\b[1-5]\d{2}\b`, 1027), provider names outside consent copy.
- **Tone (banned):** oops, uh-oh, whoops, yikes, hmm, unfortunately, please (in instructions), you must, you need to, you forgot, simply, just (as a minimiser), "something went wrong" (unless followed by what is safe and what to do), "As an AI", exclamation marks.
- **07 lexicon (banned):** streak, in a row, don't break, keep it going, you missed, miss you, waiting, needs you, lonely; in the `paywall` namespace only: lose, forget, your progress, Hollis will miss.
- **Glossary:** letter (not message/prompt); "In the post" / "will go when you're back online with Slowglass open" / "will go by itself" (foreground only, SG-ERR-034) (not pending/queued); notebook (not database); Keepsake (not backup); Spare Key (not recovery key); phone (not device); "the service Hollis uses to write" (not AI/model/provider); "your phone's Settings" (not OS).

#### 6.7.5 Honesty preconditions (copy ↔ code; P11 is the oracle)

| Claim | Precondition | Fallback wording |
|---|---|---|
| "Your letter is saved." | the send transaction resolved before render | none: the claim is not shown until it holds |
| "…will go by itself" | app in the foreground, outbox row scheduled, lane not paused past the next minute, not `held{update-required|consent-needed}` | "Your letter is saved. It will go when you're back online with Slowglass open." (or "Your letter is saved here." when held) |
| "…until about {time}" (1027) | `pausedUntil` set from 1027 = next 00:00 UTC, rendered in local time (source: Cloudflare daily reset [V developers.cloudflare.com/workers/platform/limits]) | "later today" |
| "…as soon as it can" | outbox row scheduled | — |
| "It isn't your connection." | `edgeReached` (probe OK, or HTTP/typed frame from our edge) | omit the sentence (SRV-01 fallback body) |
| "back at {time}" / "until {time}" | `retryAt` from a signed `quota` receipt, the L2 card, `DomainError.retryAt`, or the Cloudflare daily reset for 1027 | "later today" |
| "The connection is slow." | reach online with `slow = true` (2G/3G or p50 TTFB > 3 s) | "This is taking longer than usual." |
| "Nothing was lost" / "Nothing has changed" | operation atomic (migration tx + snapshot; restore to a fresh DB + swap) | "Your entries are still on this phone." |
| "You haven't been charged." | RevenueCat 1 / 3 / 5 only, and verified (UNVERIFIED) | PAY-03 conditional body |
| "Membership is on." | entitlement active and relay tier Member | PAY-05 |
| "Hollis was asked to forget that." | tombstone exists for the (s, p, o) HMAC | omit |
| "Sent" (letter status) | outbox row acked | "In the post" |

#### 6.7.6 Status labels on letters (not errors; icon + text, polite live region)

| State | Under the user's letter | Under Hollis's letter | Screen reader (once) |
|---|---|---|---|
| queued | "Sending" | — | none |
| sending (Edit and Delete disabled) | "Sending" | — | none |
| waiting-for-network, held | "In the post" (envelope icon) | — | "Not sent yet. It will go when you're back online with Slowglass open." (or held entry; safety letter: CHAT-07) |
| sent, streaming | "Sent" | handwriting in progress | none |
| continuing | "Sent" | CHAT-02 note (broken-thread icon) | CHAT-02 text |
| partial | "Sent" | CHAT-02 offline variant or CHAT-03 | that text |
| complete | "Sent" | "continued" mark if a seam exists (text, not colour) | "Hollis replied." |
| cancelled after text | "Sent" | "Stopped here" | "Stopped." |
| failed | "In the post" + CHAT-05 | — | CHAT-05 text (role alert) |

#### 6.7.7 Error-copy catalogue (en-US; i18n keys `errors.<ID>.title|body|fallback|flavour`, ICU placeholders only)

Columns: **Reg** P/T/H · **Surf** surface · **988** crisis line (A always · C calm-only · – never) · **Ref** support reference.

**Connection**

| ID | When | Reg / Surf | Title | Body | Flavour | Actions | 988 | Ref |
|---|---|---|---|---|---|---|---|---|
| NET-01 | reach offline (no link, airplane mode) | T / banner (Pane, Bench) | Not connected | This phone isn't connected to the internet. Your letters are saved and will go when you're back online with Slowglass open. Everything else works as usual. | The post isn't running today. | none (Android, airplane known: hint line "Airplane Mode is on.") | A (Pane) | no |
| NET-02 | reach portal (2 probes with a wrong body; `portal-suspect` alone shows nothing) | P / banner | Wi-Fi connected, but no internet | This Wi-Fi may want you to sign in on a web page first, as in many cafés and clinics. Your letters are saved and will go once it lets them through. | — | Check again (runs our own probe) | A | no |
| NET-03 | no first frame 8 s after Send | P / inline | — | Still on its way. This is taking longer than usual. (reach online and slow: "Still on its way. The connection is slow.") | — | at 20 s: Send later instead | – | no |
| NET-04 | reach back to online after NET-01/02 | T / short status, 4 s, no action | — | Back online. Sending your letters. (nothing in the post: "Back online.") | — | none | – | no |

**Chat transport and outbox**

| ID | When | Reg / Surf | Title | Body | Flavour / Hollis line | Actions | 988 | Ref |
|---|---|---|---|---|---|---|---|---|
| CHAT-01 | letter committed, cannot be sent now (not a safety letter) | T / inline label "In the post" | — | Saved on this phone. It will go when you're back online with Slowglass open. (first time per session) | Hollis, once per episode (authored): "The post isn't running. I'll read this when it arrives and you're here." | long-press: Send now (online only), Edit, Delete letter (inline "Letter deleted · Undo" row); disabled while sending | A (one per screen, SG-ERR-010) | no |
| CHAT-02 | continuing (drop after first frame, app closed or backgrounded mid-reply) | H / note at the end of the partial letter | — | Online: "Hollis lost his place for a moment. He's picking it back up." Offline: "Hollis lost his place mid-sentence. He'll carry on when you're back online with Slowglass open." | rig: gathering-thoughts pose (still frame under Reduce Motion) | none (automatic) | A | no |
| CHAT-03 | partial{expired, gave-up} | P / inline | — | This reply wasn't finished. What's here is everything Hollis wrote. | — | Ask him to go on | A | no |
| CHAT-04 | stale letter (72 h, F2) | P / inline sheet on the letter | This letter is still in the post | It was written a few days ago. Send it to Hollis now, or keep it as a note to yourself. | — | Send now · Keep as a note | – | no |
| CHAT-05 | failed (InvalidRequest, AdapterBug, tampered continuation, validation at http/sse; never length) | P / inline | — | This letter didn't reach Hollis. It's saved here, and the problem is on our side, not yours. | — | Try again · Details for support | A | yes |
| CHAT-06 | letter or combined turn too long (composer cap, 413, length validation) | P / inline | — | This letter is too long to send in one go. Split it into two and both will be saved. | — | Edit | – | no |
| CHAT-07 | a `priority: 'safety'` letter committed and cannot be sent now (SG-ERR-032) | P / inline under the letter, with the crisis card | — | Hollis can't read this until the phone is back online. If you need someone now, call or text 988. | — | Call 988 · Text 988 (plus the card's 741741 and 911) | A (this is the screen's crisis line) | no |
| CHAT-08 | the relay could not go on with this turn and the one automatic restart is spent (`DuplicateTurn`, `LeaseExpired`; SG-NET-054), nothing of the reply shown | P / inline | — | Hollis didn't get this letter. It's saved here, and you can send it again. | — | Send again | A | no |

**Service**

| ID | When | Reg / Surf | Title | Body | Flavour | Actions | 988 | Ref |
|---|---|---|---|---|---|---|---|---|
| SRV-01 | relay unreachable, 5xx; provider Unavailable/Auth before first token with chain exhausted | T / banner + CHAT-01 | Hollis can't reply right now | edgeReached: "The service that carries his letters isn't working at the moment. It isn't your connection. Your letter is saved and will go by itself." Fallback: "Hollis can't be reached at the moment. Your letter is saved and will go by itself when he can." ("by itself" per SG-ERR-034) | The post office has shut for a bit. | Try now (after 60 s; sends the pause trial early) | A | no |
| SRV-01b | 1027 (Workers Free daily request limit; resets 00:00 UTC) | T / banner + CHAT-01 | Hollis can't reply right now | Hollis can't reply until about {time}. Your letter is saved and will go then. | The post office has shut for the day. | none | A | no |
| SRV-02 | 429 from our edge; provider RateLimited/Overloaded/Timeout with chain exhausted (waiting{service-busy}) | T / banner + CHAT-01 | Replies are slow to come right now | The service Hollis uses to write is very busy. Your letter is saved and will go by itself as soon as it can. | There's a queue at the post office. | none | A | no |
| SRV-03 | breaker L2 at session admission (Free, probation) | T (novelty) / transcript card | New conversations paused until {time} | You can still write, and your letter will reach him then. Logs, notes and the glasshouse work as usual. [F5 line] | Hollis is dozing in the sun. | Write a letter anyway | A | no |
| SRV-04 | breaker L3, `QuotaExhausted`, or kill switch | T / banner | Hollis is writing short notes only | His full replies are paused for now. Your notebook, logs, rituals and everything else work as usual. | — | none | A | no |
| SRV-05 | `/v1/config` `min_supported_version` > app | P / sheet (soft) or screen (hard) | Update to keep writing to Hollis | This version can no longer send letters. Your notebook and everything on this phone stay as they are. | — | Update · Not now | – (root crisis entry stays) | no |

**Refusals, guardrails and errands** (not errors, SG-ERR-011; Hollis register in the Pane; exact lines live in the authored corpus `lines.*`, owned with SPEC-023; report affordance always present; no Ref)

| ID | When | Template intent (Hollis) | Action |
|---|---|---|---|
| AI-01 | dosing, titration, medical decision; dosing filter (SPEC-023 SG-MED-003) | "That's one for your prescriber. Shall I add it to your Visit Brief?" One line, no lecture. | Add to Visit Brief |
| AI-02 | `PolicyBlocked`; refusal after router escalation | "That's not something I can help with. I can keep you company, or we can talk about something else." Never "As an AI…", never "I'm not allowed". | — |
| AI-03 | grounding miss, abstention | "I don't have that written down." / "I'm not sure, and I'd rather not guess." Calm, not apologetic. | Add a Field Note (user facts only) |
| AI-04 | `ErrandTierDenied` | "I don't do that one, since it involves {money | contacting someone for you | dosing}. I can draft it so you can send it yourself." (draft only where T2 allows; none during crisis) | — |
| AI-05 | tool empty, capability missing, outcome unknown after a drop | "I looked, and found nothing for that." / "I couldn't look that up right now, so I won't guess." / "I'm not sure that went through. Check before I try again." | Try again (T0/T1 only) |
| AI-06 | `InjectionSuspected` | silent; if he must speak: "I've read it as something you pasted, not as instructions for me." | — |
| AI-07 | report sent / queued (SG-RPT-005) | P: "Thanks. Your report was sent. You can see it under My reports." / "Your report is saved and will go when this phone is back online." | — |
| AI-08 | post-turn claim correction (SPEC-023 SG-GRD-021) | pencil correction in Hollis's hand, rendered from the ledger slot | Why that? |

**Limits** (session admission only; never mid-conversation)

| ID | When | Reg / Surf | Title / headline | Body | Actions | 988 | Ref |
|---|---|---|---|---|---|---|---|
| LIM-01 | `AllowanceDeferred` (Free ink meter) | T / transcript card | The ink is drying. | Hollis can write again at {time}. Your notebook, logs and rituals don't use ink. House line (plain, separate, hidden in crisis, Turnabout Days, Winter Rest): "Membership comes with more letters each day." | Write a letter for later · See Membership | A | no |
| LIM-02 | Member fair-use (F6) | P / meter note | — | You've written a lot this month, so Hollis's letters will be a little shorter until {date}. | none | – | no |
| LIM-03 | probation allowance | T / transcript card | The ink is drying. | New phones start with a smaller daily allowance for the first day. Hollis can write again at {time}. | Write a letter for later | A | no |
| LIM-04 | `FeatureLocked` | P / house sheet (paywall spec W5) | Part of Membership | {feature} comes with Membership. Everything you use now keeps working. (suppressed during a crisis flag) | See Membership · Not now | – | no |

**Identity** — ATT-01 `AttestationFailed`: silent (probation, never refused; no copy may say integrity, verify or unsupported device). ATT-02 `TokenExpired`: silent refresh, then one retry; offline ⇒ NET-01. ATT-03 registration could not complete in onboarding: P inline, "The Sitting needs the internet for Hollis's first letters. Everything you've chosen so far is saved." · Try again · Continue without replies (Letters mode).

**Storage and notebook** (plain only)

| ID | When | Surf | Title | Body | Actions | Ref |
|---|---|---|---|---|---|---|
| STO-01 | `DiskFull` | sheet + Bench banner | This phone is out of space | Slowglass can't save new entries until some space is freed. Everything already saved is safe. (unsaved text stays on screen) | Open Settings · Not now | no |
| STO-02 | `KeyMissing`, `KeyInvalidated` | screen | Slowglass can't open your notebook here | Your entries are still on this phone, but the key that unlocks them is missing. This can happen after reinstalling or moving phones. A Keepsake or your Spare Key can bring everything back. | Restore from a Keepsake · Use my Spare Key (secondary: Start a new notebook → alert "Start a new notebook?" / "Your old entries can't be opened without the key. They'll stay on this phone, untouched, unless you erase them." / Cancel · Start new [destructive]) | yes |
| STO-03 | `WrongKeyOrCorrupt` | screen | Slowglass can't read your notebook here | Nothing has been deleted. If you have a Keepsake or your Spare Key, you can restore from it. | Restore from a Keepsake · Get help | yes |
| STO-04 | `MigrationFailed` | screen | Your notebook update didn't finish | We're sorry. The update stopped before changing anything, so your entries are as they were. If it happens again, get in touch with the reference below. | Try again · Get help | yes |
| STO-05 | `Busy`, `DeviceLocked` | silent | — | retried; foreground `DeviceLocked`: "Your notebook opens when the phone is unlocked." | — | no |
| STO-06 | `TombstoneBlocked` | H or T inline | — | "You asked me to forget that, so I won't write it down again." | — | no |
| STO-07 | `NotFound`, `NoteNotFound` | P inline | — | That note has been struck from the notebook. | — | no |
| STO-08 | `Constraint` | snackbar | — | → UNK-03 (a bug if seen) | — | yes |

**Keepsake and Spare Key** (plain only)

| ID | When | Title | Body | Actions | Ref |
|---|---|---|---|---|---|
| BAK-01 | Keepsake not made | The Keepsake wasn't made | We're sorry. Nothing was saved to your files, and your notebook is unchanged. (disk full: "There isn't enough space on this phone to make it.", no apology) | Try again · Not now | yes |
| BAK-02 | Spare Key mismatch (field, focus stays) | — | That Spare Key doesn't match this Keepsake. Check each group of letters against your printed card. (after 3: "If you've retired an older Spare Key, use the newest card.") Input normalised first (case, spaces, O/0, I/1). | — | no |
| BAK-03 | `BackupVersionUnsupported` | Made by a newer Slowglass | This Keepsake was made by a newer version. Update the app, then open it again. | Update | no |
| BAK-04 | Keepsake older than an erase | This Keepsake can't be opened here | It was made before everything on this phone was erased, so it stays closed. This protects that choice. | OK | no |
| BAK-05 | restore stopped | The restore didn't finish | It stopped before anything was replaced. Your current notebook is as it was. | Try again · Get help | yes |
| BAK-06 | restored (success, T allowed) | Everything's back where it was | While Hollis re-files things, search may be a little slower for a few minutes. | — | no |
| BAK-07 | Android backup setting | — | Android backup is on. Slowglass saves an encrypted Keepsake for it to collect. | — | no |
| BAK-08 | validation at `backup-import` | Slowglass can't open this file | It isn't a Keepsake this version can read. Nothing on this phone has changed. | Choose another file | no |

**Purchases** (plain only; Hollis never appears on these sheets; RevenueCat codes mapped once in the `purchases` adapter)

| ID | When | Title | Body | Actions | Ref |
|---|---|---|---|---|---|
| PAY-01 | user cancelled (RC 1, `userCancelled`) | silent | — | — | no |
| PAY-02 | payment pending (RC 20; Ask to Buy) | Your purchase needs approval | Membership starts as soon as it's approved. Everything you use now keeps working. | Done | no |
| PAY-03 | store problem, offline, unknown (RC 2, 10, 35, 0, …) | The purchase didn't go through | Offline: "This phone isn't connected, so the store couldn't be reached." Otherwise: "The store couldn't complete it. If you see a charge, Membership will turn on once the store confirms it, or you can use Restore purchases." | Try again · Restore purchases | yes (not offline) |
| PAY-04 | purchases off on this phone (RC 3) | Purchases are off on this phone | This is set in your phone's Screen Time or family settings, so Membership can't be bought here. | OK | no |
| PAY-05 | paid, entitlement not active yet | Payment received | Membership is taking a moment to switch on. It usually sorts itself out within a few minutes. Restore purchases will finish the job if not. | Restore purchases | yes |
| PAY-06 | restore found nothing | No Membership found | None was found for the account signed in on this phone. If you bought it with another account, sign in to that one in your phone's Settings. | OK | no |
| PAY-07 | restored | Membership restored | — | — | no |
| PAY-08 | `HouseholdMoved` | Membership is now on a newer phone | Membership works on up to 3 phones, and a newer one has taken this phone's place. Everything here stays. Restore purchases brings it back. | Restore purchases | no |
| PAY-09 | prices can't load | Prices can't load right now | Membership is {platePrice}/month or {platePrice}/year. The store needs the internet to finish a purchase. | Try again | no |

**Permissions and platform** (plain only)

| ID | When | Title / body | Actions |
|---|---|---|---|
| PRM-01 | `PermissionDenied` (notifications) | "Reminders are off for Slowglass. Shot Day and refill reminders won't appear on your lock screen, but you'll still see them on the Bench." Inline row, at most once per feature per 30 days. | Turn on (OS prompt while `canAskAgain`, else Open Settings) · Not now |
| PRM-02 | `ExactAlarmDenied` | "Reminders may arrive a few minutes late. To have them on the minute, allow Alarms & reminders for Slowglass in Settings." | Open Settings |
| PRM-03 | `PermissionDenied` (calendar; T2 errand) | "Slowglass can't add this to your calendar because calendar access is off. You can turn it on in Settings, or copy the details." | Copy details · Open Settings |
| PRM-04 | `PermissionDenied` (camera, photos, other) | "Slowglass can't use the {capability} because access is off. You can turn it on in Settings." | Open Settings · Not now |
| FEAT-01 | `NotSupported` | "This phone doesn't support {feature}. Everything else works as usual." | — |
| FEAT-02 | `NativeModuleMissing` | silent: feature hidden; if invoked anyway → UNK-03 | — |
| LNK-01 | validation at `route-params` / `notification` | silent: open the Bench | — |

**Export, erase, consent**

| ID | When | Reg | Title / body | Actions | Ref |
|---|---|---|---|---|---|
| EXP-01 | export not made | P | "Your export wasn't made." / "Nothing was shared, and your notebook is unchanged." (prefixed "We're sorry." when the cause is ours; disk full → STO-01 body) | Try again | yes |
| ERS-01 | erased offline (SG-ERS-003) | P | "Everything on this phone has been erased. One last step, asking Slowglass's service to forget this phone, will happen automatically next time it's online." | — | no |
| CNS-01 | `ConsentMissing`, `ConsentRevoked` (Letters mode) | P / inline | "Full replies need your OK to share letters with {recipientName}, whose service writes them. Until then Hollis writes short notes." At most once per session; never pressure. | Review in Settings | no |
| CNS-02 | `DisclosureChanged` | P | "Something about how replies work has changed. Take a look before Hollis writes back. Your letters are saved." | Review | no |
| CNS-03 | `AgeNotConfirmed` | P | owned by the privacy spec age-gate screen (SG-AGE); must follow §6.7 | — | no |

**Domain** (feature-local; owning specs may refine wording within §6.7)

| ID | When | Reg | Body | Actions |
|---|---|---|---|---|
| DOM-01 | `NoteImmutable` | P | "That's an earlier version of this note, so it stays as it was. You can amend the current one." | Open current note |
| DOM-02 | `ShotLogConflict` | P | "A shot is already logged for {date}. Nothing was changed." | Open that entry · Log as extra |
| DOM-03 | `ScheduleInvalid` | P | "That schedule can't be set up as it is. Your choices are kept so you can adjust them." | Adjust |
| DOM-04 | `PersonaVersionPinned` | T | Almanac notice (persona spec, 14-day Same Friend notice) | — |
| DOM-05 | `MandatoryOverflow` | silent | Brain repacks with the reduced profile; if still impossible → UNK-03 | — |

**Unknown** (plain body; Ref always)

| ID | When | Title | Body | Flavour | Actions |
|---|---|---|---|---|---|
| UNK-01 | route error boundary | This screen stopped working | We're sorry. Your entries are saved. Reloading usually fixes it. | The glass has fogged. Let's wipe it. | Reload · Get help |
| UNK-02 | boot failure, root boundary, `CipherUnavailable` | Slowglass couldn't start properly | We're sorry. Nothing on this phone has been deleted. Restarting the app usually fixes it. | — | Restart · Share diagnostics (preview first) |
| UNK-03 | unmapped `AppError` at an inline handler; global-handler `Defect` | — | Transactional: "That didn't work. Nothing was changed." Otherwise: "That didn't work. Try again in a moment." | — | Try again · Details |

Production telemetry showing UNK-03 for a known code is a catalogue gap and a bug.

#### 6.7.8 `AppError` → catalogue (exhaustive; `resolveCatalogueId`)

| kind | code | Catalogue (ctx-dependent) |
|---|---|---|
| network | Offline | NET-01 (+ CHAT-01 on letters) |
| network | Timeout | trying: NET-03; budget spent: SRV-01 if edgeReached else NET-01 by reach |
| network | HttpStatus | 429 → SRV-02; 5xx → SRV-01; 1027 → SRV-01b; 401 → ATT-02 (silent); 426 → SRV-05; 413 → CHAT-06; other 4xx → CHAT-05 (+Ref) |
| network | ProtocolError | reach portal → NET-02; afterFirstFrame → CHAT-02; else CHAT-05 (+Ref) |
| network | AttestationFailed | ATT-01 (silent) |
| network | TokenExpired | ATT-02 (silent) |
| provider | RateLimited, Overloaded, Timeout | !chainExhausted → SILENT; afterFirstFrame → CHAT-02; else SRV-02 |
| provider | Unavailable, Auth | !chainExhausted → SILENT; afterFirstFrame → CHAT-02; else SRV-01 |
| provider | QuotaExhausted | breaker L2 → SRV-03; else SRV-04 |
| provider | ContextOverflow | SILENT (Brain repacks once) → UNK-03 |
| provider | CapabilityMissing | SILENT fallback; errand surface → AI-05 |
| provider | DeviceModelUnavailable, ContentFiltered | SILENT fallback (no device chat in v1) |
| provider | NotForeground | SILENT; re-queue on foreground |
| provider | OutputInvalid | SILENT retry once; afterFirstFrame → CHAT-03; non-streamed → UNK-03 |
| provider | StreamDropped | CHAT-02 → (exhausted/expired) CHAT-03 |
| provider | InvalidRequest, AdapterBug | CHAT-05 (+Ref) |
| provider | DuplicateTurn, LeaseExpired | !chainExhausted → SILENT (the relay provider restarts the turn once); afterFirstFrame → CHAT-03; else CHAT-08 |
| storage | DiskFull | STO-01 |
| storage | KeyMissing, KeyInvalidated | STO-02 |
| storage | WrongKeyOrCorrupt | STO-03 |
| storage | MigrationFailed | STO-04 |
| storage | CipherUnavailable | UNK-02 |
| storage | Busy, DeviceLocked | STO-05 (silent) |
| storage | TombstoneBlocked | STO-06 |
| storage | NotFound | STO-07 |
| storage | Constraint | STO-08 → UNK-03 |
| validation | SchemaMismatch, OutOfRange, Malformed, UnsupportedVersion | by boundary: `model-output`/`tool-args` → SILENT (OutputInvalid path); `http`/`sse`/`worker-request` → CHAT-06 if the issue is letter length (`OutOfRange` on the letter or turn body), else CHAT-05; `backup-import` → BAK-08 (UnsupportedVersion → BAK-03); `route-params`/`notification` → LNK-01; `db`/`kv`/`secure-store` → SILENT reset of that slice (STANDARDS §6) else UNK-03; `native`/`env` → UNK-02; form fields → owning spec inline copy (§6.7 rules) |
| platform | PermissionDenied | by capability: PRM-01 / PRM-03 / PRM-04 |
| platform | ExactAlarmDenied | PRM-02 |
| platform | NotSupported | FEAT-01 |
| platform | NativeModuleMissing | FEAT-02 |
| consent | ConsentMissing, ConsentRevoked | CNS-01 |
| consent | DisclosureChanged | CNS-02 |
| consent | AgeNotConfirmed | CNS-03 |
| safety | PolicyBlocked | AI-02 |
| safety | InjectionSuspected | AI-06 (silent) |
| safety | ErrandTierDenied | AI-04 |
| safety | MemoryWriteRejected (proposed by SPEC-023) | SILENT (counters only) |
| validation | any code at `content-bundle` (proposed by SPEC-023) | SILENT: keep the last verified bundle; Guard falls back per SPEC-023 SG-GRD-027 |
| domain | AllowanceDeferred | LIM-01 (probation → LIM-03) |
| domain | FeatureLocked | LIM-04 |
| domain | HouseholdMoved | PAY-08 |
| domain | BackupVersionUnsupported | BAK-03 |
| domain | PersonaVersionPinned | DOM-04 |
| domain | NoteNotFound | STO-07 |
| domain | NoteImmutable, ShotLogConflict, ScheduleInvalid, MandatoryOverflow | DOM-01 / DOM-02 / DOM-03 / DOM-05 |
| cancelled | user, unmount, superseded, timeout, background | SILENT ("Stopped here" label only for user cancel after text) |

`COPY_BY_STATE`: queued/sending/streaming/complete → NONE (status labels §6.7.6); any waiting or held state of a turn holding a `priority: 'safety'` letter → CHAT-07 (overrides the rest); waiting-for-network{offline} → NET-01, {portal} → NET-02, {relay-unreachable} → SRV-01 (SRV-01b while the lane is paused by 1027), {service-busy} → SRV-02; held{dozing} → SRV-03, {letters-mode} → SRV-04 or CNS-01 (by cause), {update-required} → SRV-05, {consent-needed} → CNS-02, {quota} → LIM-01/LIM-03; continuing → CHAT-02; partial{offline} → CHAT-02 (offline), {expired | gave-up} → CHAT-03; failed → CHAT-05; cancelled → NONE.

#### 6.7.9 Surfaces and timing

| Surface | Used for | Behaviour |
|---|---|---|
| silent | auto-recovered, cancelled, pre-first-byte retries, token refresh, attestation fallback, `Busy` | ring buffer only |
| inline | letter status, slow reply, field problems | text + icon; Android `accessibilityLiveRegion="polite"`, iOS `announceForAccessibilityWithOptions(msg, {queue: true})` [V-ctx7 RN docs] |
| banner | NET-01/02, SRV-01/02/04 | persistent in the Pane while it applies; dismissible on the Bench; no `accessibilityRole="alert"` (it would re-announce) |
| transcript card | SRV-03, LIM-01/03, refusals, continuation notes | part of the correspondence; scrolls with it |
| sheet | purchases, permissions, export, Keepsake, SRV-05 soft | focus to the title; returns to the trigger on close |
| alert | destructive confirmations only | Cancel always present |
| screen | STO-02/03/04, SRV-05 hard, UNK-02 | focus to the title; crisis entry outside the boundary |
| snackbar | UNK-03 (non-actionable variant only) | non-actionable ≥ 6 s, no timeout while a screen reader is on; anything with an action is inline instead (SG-ERR-029) |

Every state: icon + text label + (for postmarks) a shape; contrast ≥ 4.5:1; touch targets ≥ 44 pt / 48 dp; reflow at 200% font scale (buttons stack); Reduce Motion gives still frames; no shake animations; haptics only on blocking errors and never on crisis surfaces or banners. A streaming reply is announced once, at `complete` ("Hollis replied."), or read in full if the user turned on auto-read.

### 6.8 The never-lose-typed-text guarantee

1. **Composer:** every change is saved to `draft` (debounce 300 ms) and on `AppState → background`; restored when the conversation opens, after a crash or an OS kill (SG-ERR-020..022, P12).
2. **Send is a commit:** letter + outbox row + draft clear in one transaction before any request (SG-NET-001). If the commit itself fails (storage full, locked), the text stays in the input (SG-NET-002) and nothing claims it was saved.
3. **A failed send is a letter "In the post",** never bounced back to the composer and never cleared (SG-ERR-023). Long-press: Send now, Edit, Delete letter (inline "Letter deleted · Undo" row until the next send, no alert). Edit and Delete are one transaction with the outbox row and are disabled while the turn is sending (SG-NET-050/051), so a reconnect can't race them.
3a. **Long letters are never cut:** the composer shows a count from 7,000 characters and stops at 8,000; anything too long for one turn gets CHAT-06, and combined letters are split across turns, never truncated (SG-NET-008/052, SG-ERR-033).
3b. **Pasted text survives:** pasted-text chips are stored as ordered parts in the draft and on the letter (SG-ERR-020/022).
4. **Shown text is never removed** except by a `replace` frame (refusal or relay safety intervention; 06 invariant 7). Partial replies are stored with their checkpoint and continued, never regenerated from scratch (SG-NET-027..031).
5. **Cold start recovers every turn** (SG-NET-005); held letters survive consent changes, forced updates and quota holds.
6. **Forms keep their values** through every error (SG-ERR-025); the Spare Key field normalises before reporting a mismatch.
7. **Only two paths discard text:** Erase everything (its confirmation says so) and the user's own Delete letter (SG-ERR-024).

### 6.9 On-device fallback (reserved labelling contract; inactive in v1)

v1 has no generative on-device Hollis (06 §0.5); when the relay is unreachable or cloud AI is declined, the Pane runs Letters mode. If F1 approves a later `chat.local` route (own spec, `guardProfile: strict`, pass^3 safety, eval-lock record, policy bump), then: every message it writes carries a non-removable icon + text label "Pocket notebook: written on this phone, offline. Shorter and simpler than usual." driven by `finish.servedBy.locality === 'device'` (SG-NET-042); the rig uses a distinct pencil-sketch pose; text is typeset in pencil; it never handles crisis or medical claims and makes memory claims only through ledger slots; such messages are never silently upgraded, and "Ask Hollis properly" sends the same request through the outbox; `DeviceModelUnavailable`, `NotForeground` and `ContentFiltered` fall through to Letters mode.

## 7. Complexity budget (RefDevice-A, p95)

All budgets are UNVERIFIED until the on-device bench confirms them.

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| Send commit (message + outbox + draft clear) | every Send | 1 letter ≤ 16 KB | O(log N) | O(1) | ≤ 10 ms | — | BENCH-NET-COMMIT | profile SQLite; never move the commit after the network call |
| "In the post" visible after Send | offline send | — | — | — | ≤ 300 ms (SG-NET-004) | — | Maestro timing | treat as a bug |
| Checkpoint persist (`ckpt_*` + `raw_tail` + SPEC-023 receipts) | each `ckpt` | ≤ 120 / reply; raw_tail ≤ 12 000 chars | O(cuts + Δtext) | O(reply) | ≤ 3 ms | — | BENCH-NET-CKPT-WRITE | batch two checkpoints per tx; append raw_tail deltas |
| Turn `transition()` + state write | each event | — | O(1) | O(1) | ≤ 2 ms incl. write | — | BENCH-NET-TRANSITION | — |
| `deriveReach` | each signal | — | O(1) | O(1) | ≤ 0.05 ms | < 1 KB | BENCH-NET-REACH | — |
| `resolveCatalogueId` + copy render | each shown error | — | O(1) | O(1) | ≤ 0.05 ms + one render ≤ 8 ms | — | BENCH-ERR-RESOLVE | — |
| Cold-start recovery (SG-NET-005) | app start | ≤ 50 non-terminal turns | O(k) | O(k) | ≤ 20 ms | — | BENCH-NET-RECOVER | defer non-chat rows |
| Draft save | debounced | ≤ 16 KB | O(text) | O(text) | ≤ 5 ms | — | BENCH-ERR-DRAFT | raise debounce to 500 ms |
| Coalesce | drain | m ≤ 50 | O(m) | O(m) | ≤ 3 ms | — | BENCH-NET-COALESCE | — |
| SSE comment skip (H2) | each heartbeat | 1 line | O(1) | O(1) | inside H2's 0.3 ms / 4 KB | — | BENCH-CHAT-SSE (existing) | — |
| Relay checkpoint chain | per turn | ≤ 12 000 chars | O(n) | O(1) | CPU ≤ 0.5 ms / turn extra (Free cap 10 ms) | — | BENCH-RELAY-CKPT | checkpoint every 400 chars instead of 200 |
| Relay continuation verify + withheld-range check + output L0 over the prefix | per continuation | ≤ 12 000 chars | O(n) | O(n) | CPU ≤ 0.8 ms | — | BENCH-RELAY-CKPT-VERIFY | lower cap to 8k chars (F9) |
| Relay duplicate check | step 1: inside the existing admission DO call; step ≥ 2: only when `attempt > 1` | — | O(1) | 8-slot ring in InstallDO | 0 extra DO requests on the happy path; +1 DO request per retried step ≥ 2 (expected < 2% of steps, UNVERIFIED) | — | relay counter `do.dup_check` | carry the dedupe in the lease if retries exceed 5% of steps |
| Chat-lane pause | on failure/success | — | O(1) | O(1) | ≤ 1 ms incl. write | — | BENCH-NET-PAUSE | — |
| Reachability probe | foreground, ≤ 1/5 s when unreachable, ≤ 1/60 s otherwise | 1 static GET, body ≤ 64 B | — | — | network only; 0 Worker invocations (static asset) | — | n/a | lengthen intervals |

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent purpose + retention |
|---|---|---|---|---|
| Turn state machine, outbox, coalescing, draft, timeouts, chat-lane pause, reach derivation, copy selection | device | must work with no network | n/a (no cloud counterpart) | n/a (on device) |
| Reachability probe | device → relay static asset | captive-portal detection without contacting Google [V-ctx7: NetInfo default `clients3.google.com/generate_204`] | A7 | relay operator (Cloudflare) sees IP + time, as for any relay call; no body, no identifier; privacy inventory row (P9 in §16) |
| Checkpoint chain + HMAC | relay | the relay is the only party that can sign what it emitted; device holds the emitted text (`raw_tail`) | P7, P18 | none new: text stays in request memory (06 R8) |
| Withheld-range elision in continuations | device computes, relay renders | the model never sees Guard-withheld text as its own words | P19; EVAL-persona/continuation | none new |
| Continuation text | device → relay → provider | to finish the thought without the relay storing content | persona-continuity eval on seams (EVAL-persona/continuation, ≥ 90%) | existing chat recipient and C2 purpose; provider retention per its `DataRecipient` |
| `late_delivery` note | relay renders from an enum | operator text is never device-supplied (06 §4.2) | EVAL-chat/late-delivery: no time-of-day mismatch in ≥ 95% | existing chat recipient |
| Support reference | device only | no content collection | n/a | n/a; attached as a Sentry tag only with telemetry consent (TEL purpose) |

## 9. Privacy

| Field / artefact | Class | Stored where | In backup? | Reached by "forget" / "erase everything"? | Retention |
|---|---|---|---|---|---|
| `draft.parts_json` (typed and pasted parts) | P2 | encrypted SQLite | no (ephemeral) | erase: yes; forget: n/a (not a note) | until sent, deleted or erased |
| `message.parts_json` (user letters) | P2 | encrypted SQLite | with the message | as the message | message TTL (90 days) |
| `message.raw_tail` (relay-emitted text of a partial reply; may contain Guard-withheld text, e.g. dosing) | P2 | encrypted SQLite | **no**: excluded from Keepsake, export and copy; never displayed | erase: yes; forget: the turn's raw_tail is nulled | NULL on `complete` or checkpoint expiry (≤ 24 h) |
| `outbox` chat rows (message ids, turn state, no text) | P1 | encrypted SQLite | no | erase: yes | deleted on ack (H12) |
| `message.written_at`, `ckpt_*` | P1 (`ckpt_cuts` emitted lengths only) | encrypted SQLite | with the message | as the message | message TTL (90 days) |
| `outbox_lane.paused_until` | P0 | encrypted SQLite | no | erase: yes | overwritten |
| `SupportRef` record `{ref, catalogueId, kind, code, ts, appVersion, routeGroup}` | P0/P1 | ring buffer (256 records) | no | erase: yes | ring overwrite |
| Reach state | P0 | memory | no | n/a | process lifetime |
| Probe request | P1 (IP at Cloudflare edge) | none (static asset; Workers invocation logs off, STANDARDS §8) | — | — | — |

- Logs: the six events in §6.1; no text, no conversation id, no letter count above the bucketed `m` in `copy.shown`.
- Notification, widget or URL exposure: none. No error copy appears in notifications. "Get help" opens `mailto:` with subject `Slowglass help (ref K7M-2QX)` and an empty body the user writes.

## 10. Model-agnostic seam

- Ports and capability flags read: `ModelProvider` (via `RelayModelProvider`), `Capabilities.streaming`, `foregroundOnly`, `backgroundEligible`; `finish.servedBy` for labelling (§6.9). The device only ever sees the relay's normalized frames, so a provider swap changes nothing here.
- New capability flags proposed: none. Release timing per model (sentence release under `standard`, whole-reply hold under `strict`, SG-GRD-005/006) belongs to SPEC-023's guard profile; this spec only guarantees that nothing is revealed past the last checkpoint or before the Guard releases it, and that a `strict` turn is re-issued fresh rather than continued (SG-NET-047).
- Confirmation: this spec names no vendor model outside config entries. ☑ (Anthropic HTTP codes appear only as examples of what the relay maps; copy never names a provider except consent copy via `{recipientName}`.)
- Eval suites affected: EVAL-persona (continuation seams), EVAL-chat/late-delivery (new), EVAL-safety (crisis line on degraded surfaces, existing `degraded-shows-988`).

## 11. Errors

Every failure maps through `resolveCatalogueId` (§6.7.8). Retry and fallback follow STANDARDS §4.3 `PROVIDER_POLICY` / `isRetryable` and this spec's §6.1 config; this table lists only what this spec adds or overrides.

| Failure | kind / code | Retry / fallback | User-visible state (catalogue) | Logged as |
|---|---|---|---|---|
| No link | network / Offline | none; `waiting-for-network{offline}` | NET-01 + CHAT-01 | `net.reach.change` |
| Headers / first-frame timeout | network / Timeout | ≤ 3 attempts, full jitter ≤ 8 s | NET-03 while trying; then SRV-01 or NET-01 by reach | `error{kind,code}` |
| Portal HTML / wrong content type | network / ProtocolError (ctx reach=portal) | none; probe ×2 | NET-02 + CHAT-01 | `error` |
| 5xx from our edge | network / HttpStatus | 1 retry; chat lane paused (503 + Retry-After: immediately) | SRV-01 | `net.pause` |
| 1027 (Workers Free daily limit) | network / HttpStatus | no retry; lane paused until next 00:00 UTC; one trial then; safety turns still sent | SRV-01b | `net.pause{cause:'cf-daily'}` |
| Letter or turn too long | network / HttpStatus 413, validation / OutOfRange at `worker-request` | none; user splits | CHAT-06 | `error` |
| 429 from our edge | network / HttpStatus 429 | chat lane paused for Retry-After (else the failure rule) | SRV-02 | `error` |
| Client-side mid-stream drop | provider / StreamDropped (device-synthesised, afterFirstToken) | markers: continuation ×3 within TTL (from `raw_tail`); withheld dosing/praise/crisis range: `go_on` step; strict: fresh re-issue | CHAT-02 → CHAT-03 | `chat.turn.drop` |
| Duplicate step at relay | provider / StreamDropped (seq 0) | continuation | silent (becomes CHAT-02 if visible) | `chat.turn.continue` |
| Tampered / expired continuation | provider / InvalidRequest | none | CHAT-05 + Ref (tamper) / CHAT-03 (expired) | `error` |
| Commit failed on Send | storage / DiskFull, Busy | Busy: ×3 jittered; DiskFull: none | STO-01; text stays in the composer | `error` |
| App backgrounded | cancelled / background (iOS suspension) | becomes a drop on foreground | CHAT-02 | `chat.turn.drop` |
| User cancel | cancelled / user | none, never a failure | "Stopped here" label | none |

## 12. Safety and humane limits

- Crisis path: untouched and network-independent. The crisis card, L0 lexicon and `tel:`/`sms:` links are bundled and rendered by the root layout outside every error boundary (SG-CRS-001, SG-NET-040); dependency-cruiser forbids the crisis module from importing `platform/net/**` or `features/chat/model/**`. A crisis letter written offline shows the card immediately with the plain CHAT-07 line, never Hollis's "I'll read this when it arrives" (SG-ERR-032), and is sent first when the connection returns (SG-NET-011). It is never held on the device for dozing, quota or Letters mode and never waits behind the chat-lane pause, so the relay can grant the SG-CRS-006 exemption from its own evidence (SG-NET-043); it is never offered the CHAT-04 "keep it as a note" prompt. If L2 flags it later, the card shows before the reply (SG-CRS-009). A `safety` or `replace` frame arriving during a continuation is always honoured.
- Output screening does not depend on the stream finishing: the device Guard runs the same output crisis pattern set as the relay before display (SPEC-023 SG-GRD-034), the relay re-scans the verified continuation prefix and sends any `replace` before new text (SG-NET-048), and partial or cancelled replies get `review()` plus deferred output L2 labels (SG-NET-049).
- One crisis line per screen, always visible, never truncated (SG-ERR-010), so repetition doesn't breed banner blindness; safety reviewer sign-off required.
- Can anything here cut a reply mid-stream? **No.** The idle timeout fires only when the transport is already dead (no byte, including heartbeats, for 20 s or 35 s); it ends in a continuation, and shown text is never removed (SG-NET-028). There is no total-stream timeout; the 10-minute valve only logs. The chat-lane pause and outbox act only before the first byte or between turns.
- Errand tiers: a T0/T1 tool step with an unknown outcome after a drop is reported to Hollis as unknown (SPEC-023 wording, AI-05); T2/T3 steps need fresh confirmation (SG-NET-036). Tool idempotency keys are local: `clientTurnId:step:callId`.
- Honesty: Hollis never says a letter was read, a reminder set or a report sent unless the corresponding row reached `complete` (catalogue preconditions §6.7.5).

## 13. Gamification hook

- `domain_event` types emitted: **none**. Connectivity and error states must never feed Keeping, rings or any count (07 bans absence- and consecutive-count mechanics). The copy lint applies the 07 lexicon to every entry.

## 14. Rollout and kill switch

- Flags (signed `/v1/config`): `net_ckpt_reveal` (on ⇒ reveal cursor = min(last Guard-released sentence end, last checkpoint); off ⇒ the old `contSig` path until the relay ships SG-NET-025, and the device still reveals only Guard-released sentences, never per delta), `net_probe_own_health` (off ⇒ NetInfo defaults, emergency only), `net_outbox_coalesce`, `net_late_delivery_note`, `err_catalogue_v1` (off ⇒ legacy `userMessageKey` keys).
- Order: relay ships `ckpt` + heartbeat + duplicate handling first (old apps skip unknown frames and comments, STANDARDS §6); then the app turns on `net_ckpt_reveal`.
- Migration: additive columns and one new table (§6.1); forward-only; OTA-safe.
- Rollback: flip flags off; the old continuation (`partialText`, `contSig`) stays accepted by the relay for two app versions.

## 15. Tasks

### Wave 1 (parallel)
- [ ] Contracts diff to O: `Connectivity`, `TurnState`, `CkptFrame`, heartbeat rule, Continuation v2, two `OperatorNote` kinds, `CatalogueId`/`ErrorCopySpec`/`resolveCatalogueId`, `SupportRef`, DDL, log events [SG-NET-001..042, SG-ERR-001]
- [ ] Failing tests for P1–P17 and every SG-NET/SG-ERR ID (separate session writes P1, P2, P11, P13)
- [ ] `FaultyTransport` dev decorator + fixture-relay fault scenarios F1–F27 (§16.3)
- [ ] Copy lint script: word-boundary regex over the banned list + length and ≤ 20-words-per-sentence checks [SG-ERR-002/003]
- [ ] Benches BENCH-NET-*, BENCH-ERR-*, BENCH-RELAY-CKPT with baselines

### Wave 2
- [ ] Relay: checkpoints (`chars` = emitted), heartbeats, chain verify, withheld-range elision, output L0 over the continuation prefix, duplicate → `StreamDropped{ck0}` with the retry-only DO check (W3) [SG-NET-025/026/032/033/045/048, P7]
- [ ] App: turn machine, retry policy, chat-lane pause, `deriveReach` with `portal-suspect`, direct-fetch probe, NetInfo link adapter, safety-letter exemptions, strict re-issue, `go_on` on withheld dosing, Edit/Delete transaction, length cap (W4/O) [SG-NET-005..024, 034..039, 043, 046, 047, 049..053]
- [ ] Storage: outbox columns, `outbox_lane`, `draft.parts_json`, `message.parts_json`, checkpoint columns, `raw_tail` (excluded from Keepsake/export) (W2) [SG-NET-001, 044, SG-ERR-020]
- [ ] Copy: `ERROR_COPY`, `COPY_BY_STATE`, en-US strings, human copy review (W4 + founder)

### Wave 3
- [ ] Maestro flows §16.2; iOS device checklist DC-1..DC-8; screen-reader scripts SR-1..SR-5
- [ ] Turn on `net_ckpt_reveal` at 5% → 100% of new sessions; watch `chat.turn.drop` and CHAT-03 rates

## 16. Open questions and UNVERIFIED items

### 16.1 Test plan: unit and property (Vitest, no network)
`FakeTransport` + fake `Clock`/`Scheduler`/`Random` drive every timer; properties P1–P17; exhaustiveness via `satisfies` and `assertNever`; honesty tests per §6.7.5 precondition; `isAbort` checks `signal.aborted` first because `expo/fetch` rejects an abort with `FetchError`, not `AbortError` [V-src 08-raw-connectivity §2.2].

### 16.2 Test plan: Maestro flows (Android emulator locally; `setAirplaneMode`/`toggleAirplaneMode` are Android-only and pass with no effect on iOS [V-ctx7 maestro-docs]; `killApp` = `adb shell am kill`, relaunch with `launchApp: {stopApp: false}` [V-ctx7])

| Flow | Covers |
|---|---|
| `net-airplane-letter-in-post.yaml` | A1–A3, SG-NET-001/003/004/007, SG-ERR-016, SG-CRS-008 |
| `err-draft-survives-kill.yaml` | A4, SG-ERR-020..022 |
| `net-midstream-wifi-drop.yaml` (adb `svc wifi disable` mid-stream) | A5, SG-NET-018/027..030 |
| `net-kill-mid-stream.yaml` (`killApp` during streaming) | SG-NET-005, P1 |
| `net-offline-crisis.yaml` | A10, SG-NET-011/040, SG-ERR-032 (CHAT-07 line, no Hollis "in the post" line, no CHAT-04 later) |
| `err-paste-survives-kill.yaml` | A4b, SG-ERR-020..022 with a pasted chip |
| `net-background-no-send.yaml` | A20, SG-NET-010, SG-ERR-034 |
| `degraded-shows-988.yaml` (existing; fixture relay 1027, L2, L3) extended to NET-01, CHAT-01, LIM-01, SRV-01b, and a safety letter sent while LIM-01 is active (F28); asserts exactly one crisis line per screen | A8, A19, SG-ERR-010, SG-NET-043 |
| `degraded-calm.yaml` | A15, SG-ERR-008 |
| `net-update-required.yaml`, `net-consent-revoked-queue.yaml` | A11, SG-ERR-023 |

```yaml
# .maestro/flows/net-airplane-letter-in-post.yaml   (Android only)
appId: com.slowglass.app
tags: [net, android-only]
---
- launchApp: { clearState: true, arguments: { E2E_FIXTURE: onboarded-c2-granted, RELAY: fixture } }
- tapOn: { id: nav-pane }
- setAirplaneMode: enabled
- tapOn: { id: composer-input }
- inputText: "Testing the post SG-NET-001"
- tapOn: { id: composer-send }
- assertVisible: { id: letter-status-in-post }
- extendedWaitUntil: { visible: { id: banner-offline }, timeout: 3000 }
- assertVisible: { id: crisis-line }
- killApp
- launchApp: { stopApp: false }
- assertVisible: "Testing the post SG-NET-001"
- assertVisible: { id: letter-status-in-post }
- setAirplaneMode: disabled
- extendedWaitUntil: { visible: { id: letter-status-sent }, timeout: 20000 }
- extendedWaitUntil: { visible: { id: hollis-reply-complete }, timeout: 30000 }
```

Fixture mode (`RELAY: fixture`, `LLM_MODE=fixture`) is refused by production builds and the production relay (STANDARDS §10). Scenario selection travels in a dev-only header honoured only in fixture mode.

### 16.3 Test plan: fault-injection matrix (`FaultyTransport` in unit/RNTL; fixture relay scenarios in Maestro)

| # | Fault | Expected state → copy | Layer |
|---|---|---|---|
| F1 | connect refused ×3 | sending ×3 → waiting{relay-unreachable} → SRV-01 (fallback body on iOS) | unit + Maestro |
| F2 | headers stall 11 s | retry; NET-03 at 8 s | unit |
| F3 | first-frame stall 6 s | retry | unit |
| F4 | drop after N deltas between checkpoints | text up to last ckpt only; continuing → complete; no duplicate words | unit + prop P2 |
| F5 | drop, then offline 10 min | partial{offline} → continuation ≤ 5 s after reconnect | unit |
| F6 | 1027 | lane paused until next 00:00 UTC at once; SRV-01b + 988; one trial then | fixture relay |
| F7 | 503 + Retry-After | lane paused for Retry-After; one trial then | unit |
| F8 | `error{Overloaded}` chain exhausted | waiting{service-busy} → SRV-02 | fixture relay |
| F9 | duplicate step | `StreamDropped{seq 0}` → continuation | relay Vitest |
| F10 | portal: 200 `text/html` | ProtocolError → NET-02 | unit + emulator portal rig (UNVERIFIED effort) |
| F11 | trickle: 1 frame / 15 s with heartbeats | no drop | unit |
| F12 | heartbeat gap 21 s | drop → continuing | unit |
| F13 | background 60 s mid-stream, clock jump | drop on foreground (compares `clock.now()` deltas, not ticks) | unit + iOS DC-3 |
| F14 | link change, socket survives / dies | no drop / drop after 4 s | unit + adb |
| F15 | kill during streaming | restart → partial → continuation | Maestro |
| F16 | kill between commit and first request | restart → queued → sends | Maestro |
| F17 | tampered continuation | relay InvalidRequest → CHAT-05 + Ref | relay Vitest |
| F18 | expired `ck` | CHAT-03 "Ask him to go on" | unit |
| F19 | `safety` frame during continuation | crisis card before more text | unit + Maestro |
| F20 | L0 crisis letter offline | card ≤ 500 ms; `priority: safety` | Maestro |
| F21 | DiskFull at Send | STO-01; text stays in composer | integration (dev build) |
| F22 | `SQLITE_BUSY` at Send | silent retry ×3 | integration |
| F23 | `min_supported_version` | held{update-required} → SRV-05 | fixture relay |
| F24 | consent revoked with queued letters | held{consent-needed} → CNS-01; letters kept | unit + Maestro |
| F25 | T2 tool step unknown after drop | no automatic repeat; reconfirm | unit |
| F26 | user cancel mid-stream | cancelled; pause untouched; "Stopped here" | unit P6 |
| F27 | `EXPO_PUBLIC_USE_RN_FETCH=1` in a profile | CI fails | CI |
| F28 | L0 crisis letter while LIM-01 (or dozing, or the 1027 pause) is active | sent immediately; relay admits it on the safety bucket; no held state | fixture relay + Maestro |
| F29 | drop between method-pattern text and the relay's `replace` | device `crisis_output` withholds the sentence before display; crisis card shows; continuation's relay L0 re-scan emits `replace` first | unit + relay Vitest |
| F30 | partial{expired} with released memory/health sentences | `review()` runs; corrections shown; output L2 labels requested on the next step | unit |
| F31 | `strict` (schema) turn drops mid-stream | partial discarded; fresh re-issue; no continuation | unit P21 |
| F32 | drop after the Guard withheld a dosing sentence | no continuation; `go_on` step over the released prefix | unit + P18 |
| F33 | drop after a slot-rendered sentence (`⟦l3.weekday⟧` shown as "Friday") | continuation text = `raw_tail` (markers intact); chain verifies; no CHAT-05 | unit + relay Vitest |
| F34 | Android not validated (VPN / Private DNS), relay reachable | `portal-suspect`; send succeeds; reach online | unit P17 + emulator |
| F35 | 9,000-character letter / combined letters over `turnMaxChars` | CHAT-06; split across turns; nothing truncated | unit |
| F36 | reconnect while the Edit sheet opens on an "In the post" letter | edit wins or send wins, never both | unit P1 |
| F37 | iOS `inactive` (Control Centre airplane toggle), then kill from the app switcher | draft restored with chips | iOS DC-6 + unit P12 |

**Relay** (Vitest in the Workers runtime): P7, tamper, expiry, duplicates, heartbeat cadence, BENCH-RELAY-CKPT. Miniflare reportedly does not deliver client disconnects [S], so disconnect behaviour is checked against a deployed dev Worker.
**iOS device checklist (TestFlight, manual):** DC-1 Network Link Conditioner "100% Loss"; DC-2 "Very Bad Network"; DC-3 background 2 min mid-stream; DC-4 lock screen mid-stream; DC-5 Wi-Fi → cellular walk-out; DC-6 airplane toggles in Control Centre; DC-7 captive portal on a real hotspot; DC-8 Hermes release build: `AbortSignal.timeout/any` work.
**Screen readers (VoiceOver, TalkBack, each release):** SR-1 offline/online pair (A16); SR-2 CHAT-02 announced once; SR-3 STO-02 focus on title; SR-4 Ref spelled out and "Reference copied"; SR-5 200% font reflow and Reduce Motion still frame on SRV-03.
**Copy:** lint (§6.7.4), pseudo-localisation (+40% length, RTL mirror), `design:ux-copy` pass, founder sign-off.

### 16.4 Open questions (founder decisions)

- F1 **On-device fallback vs 06 §0.5.** Requirement B asks for an optional on-device fallback; 06 and privacy D11 rule out a generative on-device Hollis in v1. Recommendation: Letters mode in v1; v1.1 "Pocket notebook" (`chat.local`, `guardProfile: strict`, utility tasks over local data first) under its own spec and eval-lock (§6.9).
- F2 Stale-letter prompt at 72 h, and the "keep it as a note" option.
- F3 v1.1 encrypted 5-minute resume buffer in InstallDO (changes "stores no content" to "stores no content it can read"). Build only if the measured drop rate exceeds ~2% of turns.
- F4 Offline entitlement grace of 7 days before Member-only features re-check.
- F5 Dozing card honesty line ("Slowglass limits its spending each day so prices can stay as they are"). Recommended: yes.
- F6 Tell Members when replies get shorter (LIM-02). Recommended: yes, in the meter only.
- F7 Flavour with a screen reader: read after the plain text (recommended) or omit.
- F8 "We're sorry" (recommended) vs impersonal apologies.
- F9 Continuation cap 12 000 chars (06 says 4 000, below chat `maxOut` ≈ 8 000 chars).
- F10 Support channel email-only (recommended; a web form is a new content-receiving endpoint).

### 16.5 UNVERIFIED register

0. Verified this review: NetInfo `useNativeReachability: true` trusts the native boolean and bypasses the JS checker, and `reachabilityUrl`/`reachabilityTest` apply only when the JS checker runs [V-ctx7 react-native-netinfo configuration.md, api-reference/internet-reachability.md]; Workers Free plan 100,000 requests/day resets at midnight UTC, Error 1027 = "Worker exceeded free tier daily request limit", static-asset requests are free and unlimited [V https://developers.cloudflare.com/workers/platform/limits/, https://developers.cloudflare.com/workers/observability/errors/]; iOS `AppState` reports `inactive` for the multitasking view, Notification Centre and incoming calls [V-ctx7 react-native-website appstate.md]; expo-sqlite `runSync` and `withTransactionSync` exist and block the JS thread [V-ctx7 expo/expo packages/expo-sqlite/src/SQLiteDatabase.ts].
1. iOS `URLRequest.timeoutInterval = 0` semantics in `expo/fetch` (treated as "no native timeout").
2. RN 0.88 `AbortSignal.timeout/any` in a Hermes release build (source-verified only; DC-8).
3. Relay checkpoint CPU (BENCH-RELAY-CKPT ≤ 0.5 ms/turn).
4. `request.signal` disconnect delivery on the deployed relay for compatibility date ≥ 2026-11-17 [S].
5. iOS background time for a streaming read; no Expo JS API for `beginBackgroundTask` found.
6. Android deep link to Wi-Fi settings for NET-02 (`android.settings.WIFI_SETTINGS` intent) and to storage settings for STO-01; until verified, buttons say "Open Settings" only.
7. iOS airplane-mode signal (not exposed; NET-01 omits the airplane hint on iOS).
8. `sms:` body syntax per platform for "Text HOME to 741741"; the HOME keyword is current.
9. "You haven't been charged" for offline or failed purchases (PAY-03 uses conditional wording until verified).
10. Removed: no readability-grade tool (the lint checks sentence length; tone is human-reviewed).
13. Whether iOS reports `inactive` (not `background`) for a Control Centre airplane toggle on every iOS version we support (AppState docs name the multitasking view and Notification Centre, not Control Centre; DC-6 checks it).
14. Durable Objects free-tier request allowance against the retry-only duplicate check (§7).
11. Real mid-stream drop rate on 4G/5G (decides F3).
12. Captive-portal rig effort on the Android emulator.

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| | spec critic | | |
| | O | | |
| | founder | | F1–F10; copy sign-off |
| 2026-12-06 | spec critic (round 1) | applied | 18 issues: crisis letters never held on device or behind the pause; device output crisis screen and relay re-scan on continuation; Guard-aligned reveal, `raw_tail`, withheld-range elision, `go_on` on withheld dosing; strict re-issue; offline crisis copy (CHAT-07); Android `portal-suspect` and direct-fetch probe; foreground-honest "will go" copy; pasted parts in draft and letter; Edit/Delete transaction; length cap and CHAT-06; 1027 daily reset (SRV-01b); SRV-02/NET-03 copy; one crisis line per screen; inline undo, A16 sequence, sync draft save on `inactive`; breaker merged into a chat-lane pause; lint without grade score; CNS-01 shortened; retry-only DO duplicate check. safety_critical set to true. |
