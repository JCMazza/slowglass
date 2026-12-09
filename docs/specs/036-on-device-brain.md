---
id: SPEC-036
title: On-device Hollis brain (local model adapter, first-run download)
status: draft
owner: W3
reviewers: [O, human]
safety_critical: false
systems: [adapter, download manager, app]
areas: [MODEL]
adrs: [ADR-0010]
flags: [OnDeviceConfig.enabled]
contracts: [apps/mobile/src/platform/models/on-device/config.ts (adapter-local; no port change)]
supersedes: null
date: 2026-12-09
---

# SPEC-036: On-device Hollis brain

<!-- LITE SPEC (SPEC-PROCESS §14): requirements, properties, errors and budget rows. Spike behind a flag;
     research and model choice in docs/research/08-on-device-llm.md. Reviewers include `human`: native dependency. -->

## 1. Problem

Every reply goes to a cloud model through the relay: it costs money per message, needs a network and sends
the letter off the phone. The founder asked (2026-12-09) for Hollis to be able to run on the phone itself.
This spec covers the adapter and the model download only. It does not cover making it the default.

## 2. Goals and non-goals

- Goal: a `ModelProvider` adapter (`on-device`) that serves chat turns from a local GGUF model via llama.cpp.
- Goal: a first-run download that is resumable, Wi-Fi first, checksummed and observable from the UI.
- Non-goal: wiring it as the default route, the settings screen, or porting the relay's output safety to
  the device (all required before rollout, §14).

## 3. Requirements (EARS)

- SG-MODEL-101 (state) While `OnDeviceConfig.enabled` is false, the adapter shall answer every turn with `DeviceModelUnavailable` before any token and report no capabilities.
- SG-MODEL-102 (unwanted) If the phone lacks arm64-v8a, has less RAM than the model's `minRamBytes`, has no verified model file, or the weights fail to load, then the adapter shall end the turn with `DeviceModelUnavailable` before any token.
- SG-MODEL-103 (event) When a turn is served, the adapter shall stream each native token as a `text_delta`, then `usage` with zero cost, then `finish`.
- SG-MODEL-104 (event) When the caller aborts, the adapter shall stop the native completion and end with `cancelled`, emitting nothing after it.
- SG-MODEL-105 (unwanted) If the deadline passes, then the adapter shall stop the native completion and end with `Timeout` before the first token or `StreamDropped` after it.
- SG-MODEL-106 (ubiquitous) The adapter shall put only the persona's frozen segments in the system turn and render device `session` segments as tagged data at the start of the first user message.
- SG-MODEL-107 (event) When the request asks for JSON output, the adapter shall pass its schema to the runtime as a decoding constraint.
- SG-MODEL-108 (unwanted) If a request carries tools, images or a continuation, then the adapter shall end with `CapabilityMissing`; if it carries a system role or an unsigned continuation, `InvalidRequest`.
- SG-MODEL-109 (ubiquitous) The adapter shall run at most one completion at a time and load the weights at most once per path per app session, including after a failed load.
- SG-MODEL-110 (state) While the network is cellular or unknown and the person has not allowed mobile data, the download manager shall wait in `waiting-for-wifi` and fetch nothing.
- SG-MODEL-111 (event) When a download restarts after a pause or a dropped connection, the download manager shall request only the bytes after the partial file.
- SG-MODEL-112 (unwanted) If the downloaded file's SHA-256 differs from the pinned checksum, then the download manager shall delete it and never report it ready.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | invariant | ∀ request, ctx: the event stream passes the conformance kit (one terminal event, last; usage before finish; nothing after abort) | 103, 104, 105, 108 | `on-device-provider.test.ts` |
| P2 | invariant | ∀ download runs: `ready` ⇒ the file at `finalPath` has `bytes` length and the pinned hash | 112 | `model-download.test.ts` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | flag on, model ready | a letter is sent | tokens stream, then finish | unit (fake native); device smoke test (08 §7) |
| A2 | phone with 4 GB RAM | a letter is sent | `DeviceModelUnavailable`; the router falls back; the letter is kept | unit |
| A3 | download at 50 % | the connection drops, then returns | the next start resumes from 50 % | unit |

## 6. Design

The adapter folder `apps/mobile/src/platform/models/on-device/` has a native seam (`engine.ts`: `NativeLlm`,
`NativeSession`) implemented by `native-llama.ts` (llama.rn, lazily imported) and by the test fake. The
provider never imports native code. The download is a small state machine (`absent → waiting-for-wifi |
downloading → paused | verifying → ready | failed`) exposed through `subscribe`/`getSnapshot` for
`useSyncExternalStore`.

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| Token queue (array + head index) | push / pull | O(1) amortized | O(output tokens) | ≤ maxOutputTokens | native callback → async generator, no drops |
| Promise-chain mutex | lock | O(1) | O(waiters) | 1–2 turns | llama.cpp contexts serve one completion at a time |

## 7. Complexity budget (RefDevice-A, p95)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| Model load | first local turn per app session | 1 file | O(file) mmap | O(weights) | 8 s | ≤ 3.2 GB | BENCH-MODEL-ONDEVICE-LOAD | fall back to relay for the session |
| Time to first token | each local turn | ≤ 3,500 prompt tokens | O(prompt) | O(context) | 6 s (KV prefix reused) | ≤ 3.5 GB | BENCH-MODEL-ONDEVICE-TTFT | shorten history; smaller model |
| Decode | each local turn | ≤ 256 tokens | O(output) | O(1) per token | ≥ 8 tok/s | — | BENCH-MODEL-ONDEVICE-DECODE | smaller model |
| SHA-256 of the file | once per download | ≤ 3 GB | O(file) native | O(1) | 30 s | O(1) | BENCH-MODEL-ONDEVICE-HASH | none (one-off) |

All budgets UNVERIFIED until the device smoke test (08 §7).

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent |
|---|---|---|---|---|
| Chat reply | device | zero cost, offline, private | W6 eval suite vs the relay route; bake-off in 08 §4 is indicative only | n/a (on device) |
| Model file download | model host (Hugging Face) → device | weights only; no user data sent | n/a | no user data; IP address only (disclose in privacy notice) |

## 9. Privacy

| Field / artefact | Class | Stored where | In backup? | Reached by "erase everything"? | Retention |
|---|---|---|---|---|---|
| Model file (`<key>.gguf`) | P0 (public weights) | app-private files dir | no | yes (delete with app data) | until removed |

- Logs: none added. No prompt, token or reply text is logged.

## 10. Model-agnostic seam

- Ports: `ModelProvider` only. Capabilities: `locality: 'device'`, `structuredOutput: 'grammar'`, `foregroundOnly: true`.
- No port or contract change. Model names appear only in config entries (`models.ts`).
- Eval suites affected: W6 persona/safety suites must run against the on-device route before the flag flips.

## 11. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| flag off, unsupported phone, no model, load failure | provider / DeviceModelUnavailable | fallback (PROVIDER_POLICY) | none (SILENT); letter kept | `error{kind,code}` |
| abort | cancelled / user | none | none | — |
| deadline | provider / Timeout, StreamDropped | per policy | CHAT-02 / CHAT-03 | `error{kind,code}` |
| tools, images, continuation | provider / CapabilityMissing | fallback | none | `error{kind,code}` |
| download: no space, checksum, network, storage | download state `failed` | person retries | settings copy (to write) | none |

## 12. Safety and humane limits

- Crisis path: unchanged. The device L0 screen runs on the letter before any provider (SPEC-008) and the
  crisis card never depends on a model. The local model also gives 988 in the bake-off, but that is not relied on.
- The relay's output safety (relay/src/safety/output.ts) and the strict Guard do NOT run on this path yet.
  Making the flag default-on is blocked until they run on device (§14).

## 13. Gamification hook

- none

## 14. Rollout and kill switch

- Flag: `OnDeviceConfig.enabled` (false everywhere). Not in `config/device-models.ts` yet (O-owned).
- Before default-on: output safety + strict Guard on device; W6 eval lock for (route, model); device bench on
  RefDevice-A; download consent copy (hollis-voice); privacy notice line for the model host.
- Rollback: flag off; the router uses the relay.

## 15. Tasks

### Wave 1
- [x] Adapter, download manager, fake native, contract tests [SG-MODEL-101..112, P1, P2]
- [ ] Device smoke test on a real arm64 phone [A1]
- [ ] Composition-root wiring behind the flag (O)

## 16. Open questions and UNVERIFIED items

- llama.rn 0.12.9 on RN 0.88 / New Architecture: UNVERIFIED until the device smoke test.
- Prefill time of the ~2.5k-token persona on mid-range phones (KV session reuse may be needed).

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| 2026-12-09 | W3 (author) | draft | spike PR |
