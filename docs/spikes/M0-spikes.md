# M0 spikes (06-m0-brief, "SPIKES IN M0")

Date: 2026-12-07. Branch `ws/m0-scaffold`. Host: Windows 11, RTX 4070 Laptop, Node 24.
Device: Android emulator `slowglass_api35` (API 35, Google Play x86_64, 4 GB RAM, WHPX, host GPU), debug dev
build from `m0-android-dev-build.md`, JS served by Metro in dev mode. Relay: `wrangler dev` (LLM_MODE=dev,
`qwen3.5:4b` on Ollama, then fixture) reached through `adb reverse tcp:8787 tcp:8787`.

**Emulator numbers are indications, not pass/fail evidence for device budgets.** The emulator runs x86_64 on a
laptop CPU that is several times faster than RefDevice-A (ALGORITHMS §0), and the dev bundle is unminified with
`__DEV__` checks on. Spikes whose pass condition names an iPhone, a low-end Android or RefDevice-A are
recorded as **DEFERRED** (zero spend: no physical devices and no store accounts yet), each with its fallback.

How to re-run: open the app, Dev gallery, "M0 spikes" (`app/(dev)/spikes.tsx`). Probes live in
`apps/mobile/src/platform/{models/relay/sse-spike,sqlite/spike,embedder/spike}.ts`,
`apps/mobile/src/shared/lib/vector-spike.ts` and `apps/mobile/src/shared/ui/rig-smoke.tsx`; the composition
root wires them only when `__DEV__`. The relay CPU bench is `node --import tsx relay/bench/turn-cpu.mjs`.
Screenshot: `m0-android-spikes.png`.

## Summary

| # | Spike | Where run | Result | Fallback / next step |
| - | ----- | --------- | ------ | -------------------- |
| 1 | SSE through a Worker into `expo/fetch` | emulator debug build → `wrangler dev` | **PASS** (debug build); release-APK leg **DEFERRED** | Release APK + deployed `workers.dev` relay in W3-S1 (no account cost, but needs the founder's Cloudflare login). Fallback if a release build buffers: `react-native-sse`-style XHR reader behind the same port |
| 2 | SQLCipher open, wrong key, missing cipher | emulator | **PASS** | none needed |
| 3 | Worker CPU for a cold `/turn` | Node 24 (V8), zod jitless | **AT RISK** on Workers Free (cold 14–20 ms > 10 ms) | see §3: measure on a deployed Worker; trim cold work; Free CPU is averaged, Paid is 30 s |
| 4 | App Attest verify CPU on a cold Free isolate | — | **DEFERRED** (needs iPhone + Apple account + deployed Worker) | research bench: ECDSA P-256 verify ≈ 0.1 ms warm in V8; probation path never refuses (ADR-0011) |
| 5 | Skia rig at 60 fps on low-end Android and iPhone | emulator smoke | indication **58.6 fps**; spike **DEFERRED** | ADR-0012: fewer vertices, baked shell texture per palette |
| 6 | S-1 vector p95 ≤ 25 ms at 10k on RefDevice-A | emulator (Hermes) | indication **p95 19–21 ms**; spike **DEFERRED** | `NativeKernelIndex` Expo module before the Dec 14 freeze if RefDevice-A misses; else lower N cap, else FTS-only (SG-MEM-004) |
| 7 | ExecuTorch embedder on RN 0.88, peak RSS on a 4 GB device | emulator | **PASS** (loads and embeds on RN 0.88 / New Arch); 4 GB RSS leg **DEFERRED** | `RelayEmbedder` only if no on-device candidate passes (ALGORITHMS §H5) |
| 8 | Android backup folder empty before consent (`bmgr backupnow`) | emulator | **PASS** (zero bytes leave); positive control **open** | see §8 |

## 1. SSE through the relay into `expo/fetch` — PASS (debug build)

`runSseSpike` POSTs a `dev.local` turn to `http://localhost:8787/v1/turn` with `fetch` from `expo/fetch` and
reads `res.body.getReader()` incrementally; every `data:` block is parsed with the contracts `SseFrame` schema.

| Run | Headers | First frame | Total | Reads | Frames | Text |
| --- | ------- | ----------- | ----- | ----- | ------ | ---- |
| short, Ollama cold | 1018 ms | 1028 ms | 17.0 s | 57 | meta → delta → usage → quota → done | 940 chars |
| short, warm | 108 ms | 111 ms | 2.2 s | 42 | same | 549 chars |
| long (~700 tokens), warm | 87 ms | 91 ms | 10.5 s | 174 | same | 2,952 chars |

Every run: HTTP 200, `text/event-stream; charset=utf-8`, 0 invalid frames, stream ended with `done`. The
number of reads (42–174) shows the body arrives as a stream, not one buffered blob. Mid-stream continuation is
covered in workerd by the relay tests (`GOLDEN_MIDSTREAM_529_SSE`).
**Deferred:** the brief names a *release* APK. A release build changes the JS engine flags and the OkHttp
stack is the same, so the risk is low, but it is not shown here. It needs a deployed relay too (spike 3).

## 2. SQLCipher open, wrong key, missing cipher — PASS

On a throwaway `spike-cipher.db` (never the user's DB):

- key A: ok · SQLCipher 4.17.0 community · open 42.6 ms (emulator, raw 256-bit key, no PBKDF2)
- wrong key B: `WrongKeyOrCorrupt` (the driver closes the handle and leaves the file untouched)
- no key at all, which is what a build without SQLCipher sees: the file is unreadable. With the guard, such a
  build stops earlier with `CipherUnavailable` because `PRAGMA cipher_version` is empty (unit-tested in
  `expo-sqlite-driver.test.ts`; a cipher-less native build cannot be produced from this app config)
- key A again: the canary row reads back

## 3. Worker CPU for a cold `/turn` — AT RISK on Free

`relay/bench/turn-cpu.mjs` runs the real `handleTurn` (capped read, zod entry validation, L0, admission via an
in-memory stub, lease and receipt HMAC, chain resolution, the executor, the SSE encoder with per-frame zod
checks) in a fresh Node process per case, with zod in jitless mode as on Workers (no `new Function`). Request:
31 messages, 13.8 KB. Wall time is the CPU proxy (the turn has no real I/O; Windows `process.cpuUsage` ticks
at 15.6 ms).

| Output | Cold turn (first request in the isolate) | Warm p50 / p95 | SSE |
| ------ | ---------------------------------------- | -------------- | --- |
| 400 tokens | 13.7–14.0 ms | 1.3 / 2.7 ms | 62 frames, 4.8 KB |
| 2,000 tokens | 19.1–19.6 ms | 3.9–4.1 / 5.6 ms | 290 frames, 20 KB |

Module evaluation (startup, counted against the separate 1 s startup limit) was ~95–105 ms including tsx's
transpile, so the real bundle is lower. Warm turns are far inside 10 ms. **Cold turns exceed the 10 ms Free
CPU limit on this host.** Cloudflare averages CPU over requests and does not kill on the first overrun, but a
busy relay with many cold isolates would hit 1102 errors. Next steps (W3-S1, before Dec 14):

1. Measure on a deployed `workers.dev` Worker with `wrangler tail` CPU time (needs the founder's free
   Cloudflare login; Free plan, zero spend).
2. Cut cold work: validate SSE frames with zod in dev and tests only (types already guarantee the shape), and
   warm the hot schemas at module scope (startup budget instead of request CPU).
3. If still over: Workers Paid ($5/mo) has a 30 s CPU limit. That is a founder decision (queued; not spent).

## 4. App Attest verify CPU — DEFERRED

Needs an iPhone, the Apple Developer account and a deployed Worker. The research bench
(`C:\tmp\relay\bench\cold.mjs`) measured ECDSA P-256 verify in V8 at well under 1 ms warm. Fallback: the
probation path (ADR-0011) admits unattested installs with tighter limits and never refuses, so a slow verify
cannot block chat.

## 5. Skia rig smoke — indication only, spike DEFERRED

`RigSmoke` draws a rig-shaped scene (body, head, blinking eyes, two swinging arms, a blurred lamp glow, 24
drifting glints: ~35 draw ops and one blur) from one Reanimated frame callback on the UI thread, and records
frame intervals in the same callback. Emulator, 10 s: **58.6 fps average, 587 frames, 2 janky frames
(> 1.5 vsync), worst 166.7 ms** (the first frame after mount). This says the Skia + Reanimated 4 + Fabric stack
works on RN 0.88 and paces at display rate on a fast host. It says nothing about a low-end phone: the S5 pass
needs a low-end Android and an iPhone. Fallback (ADR-0012): fewer vertices, a baked shell texture per palette.

## 6. S-1 vector search at 10k — indication p95 19–21 ms, spike DEFERRED

`vector-spike.ts` implements the H5 `JsQuantizedIndex` query path: int8 vectors (d = 384), sign bits
(12 × u32), 2% excluded rows, Hamming prefilter with a counting-sort threshold to k′ = 80, exact int8 rescore,
top 8. Hermes, dev bundle, 60 queries: **p50 17.3 ms, p95 19.2 ms, max 20.5 ms** (flat functions) and **p50 18.5 ms,
p95 21.1 ms, max 23.7 ms** (the committed class version, per-row method calls); excluded rows in results: 0.
Building the 10k index took 1.0–1.2 s (not part of S-1). The budget is 25 ms on RefDevice-A, whose cores are
roughly 2–4× slower than this host (UNVERIFIED), so the JS path will **likely miss** on RefDevice-A.
Recommendation for W2 before the Dec 14 native freeze: start the ~100-line `NativeKernelIndex` Expo module
(NEON / Accelerate) now as the adapter behind `VectorIndex`, and keep the JS index for tests and small N.

## 7. ExecuTorch embedder — PASS on RN 0.88 (4 GB RSS leg DEFERRED)

react-native-executorch 0.11.1, `multi-qa-MiniLM-L6-cos-v1` XNNPACK int8 (the H5 default candidate),
telemetry turned off (`setTelemetryEnabled(false)`) before the first download. The model is downloaded from
Hugging Face on first use (free; ≈ 23 MB) and cached.

| Run | Download / cache | Load | First embed | Warm p50 / p95 (n = 25) | Dims |
| --- | ---------------- | ---- | ----------- | ----------------------- | ---- |
| first | 2.9 s (download) | 128 ms | 19.1 ms | 4.8 / 7.4 ms | 384 |
| cached | 66 ms | 127 ms | 22.1 ms | 7.8 / 17.7 ms | 384 |

Memory (`dumpsys meminfo`, debug build): TOTAL RSS 692 MB before, peak 766 MB during load and embed
(**+75 MB**), 703 MB after dispose. The debug baseline is inflated by dev tooling; the 4 GB-device leg
needs a release build on a real 4 GB phone (DEFERRED).

## 8. Backup folder empty before consent — PASS (positive control open)

With Backup Manager enabled on the local transport, `bmgr backupnow com.jcmazza.slowglass` reports
`ERROR_PREFLIGHT` / "Transport rejected package": the preflight measured nothing to send, so **no app data
left the device**. `files/backup/` did not exist before consent; the SQLite folder, SecureStore prefs and the
dev bundle are outside the include rules.

Open: the positive control. Planting a file in `files/backup/` was rejected the same way, because our rules
require client-side encryption (`disableIfNoEncryptionCapabilities="true"`) and the local transport did not
advertise it, even with `backup_local_transport_parameters=fake_encryption_flag=true`. So this run proves
"nothing leaves without consent and an encrypted transport", but not yet "the consented file does leave".
W6 should rerun the control with a Google account on the emulator's GMS transport (free) during the backup
slice. All emulator backup settings were restored afterwards (transport back to GMS, Backup Manager off).
