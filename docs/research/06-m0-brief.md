# Revised M0 scaffold brief (from design workflow, 2026-12-06)

> **Orchestrator overrides (founder rules, take precedence over the brief below):**
> - **Zero spend until the founder says "ready".** M0 "done" = Android emulator dev build + local relay (`wrangler dev`) + CI green. The iPhone EAS build and the Play internal-track AAB are DEFERRED (they need the $99 / $25 accounts). Workers Paid and the custom domain are deferred too.
> - **Local AI brain in dev:** add an `ollama` adapter (OpenAI-compatible endpoint at localhost:11434, model chosen to fit an 8 GB RTX 4070) next to the fixture provider; it is the default dev route. Claude adapter is built and contract-tested with fixtures but makes no paid calls until "ready".
> - **Guardrails + connectivity:** fold in `docs/specs/guardrails-and-grounding.md` and `docs/specs/connectivity-and-errors.md` (GuardrailPipeline port, chat-turn state machine, error-copy keys) into contracts/core v0.
> - **Gamification:** keep the data model extensible for Keeping (`docs/research/07-gamification-keeping.md`); rings are laid by time, not per shot.
> - Spikes needing a physical iPhone or low-end Android are recorded as DEFERRED, not failed.

M0 scaffold brief (one blocking session, Dec 7–8, run by O). Also reproduced in docs/research/06-local-first-architecture.md §11.5.

OWNED PATHS (O only):
- Root configs: tsconfig.base.json, eslint.config.mjs, .dependency-cruiser.cjs, Prettier, Knip, turbo.json, pnpm-workspace.yaml, lefthook.yml, .npmrc, .nvmrc, .gitattributes.
- pnpm-lock.yaml and every package.json.
- packages/contracts/**, including the route table and RelayRoutes.
- packages/core/src/{result.ts, errors/**, ports/**, testing/**}.
- apps/mobile/{app.config.ts, plugins/**, src/composition/**, src/routes.ts, src/config/device-models.ts}, and eas.json.
- relay/{wrangler.jsonc, src/index.ts, src/core/**, config/**}.
- .github/workflows/ci.yml, CLAUDE.md, specs/constitution.md, docs/adr/0001–0012.
- scripts/{spec-lint, spec-trace, gen-adapters, gen-ownership}.ts.
Every other path in the §11.1 tree is created only as a typed stub for its owning stream.

REPO AND TOOLING:
- pnpm 10 + Turborepo using the canonical §11.1 tree. gen-ownership.ts emits the ownership table and the lint globs from it.
- Typed stubs at their final paths for:
  - every adapter (index.ts + adapter.json)
  - every route file and relay route module
  - the DO classes: InstallDO, HouseholdDO, SpendDO, ReportDO, TallyDO
  - every feature index.ts
- TypeScript 6.x with strict, exactOptionalPropertyTypes, noUncheckedIndexedAccess, noPropertyAccessFromIndexSignature, verbatimModuleSyntax, erasableSyntaxOnly and moduleResolution bundler.
- ESLint flat config per STANDARDS §9.1, with these fixes:
  - max-params off in src/hot/**
  - check-file applies to src/** only, so expo-router files are excluded
  - test and bench files exempt from the purity rule
  - @slowglass/core/testing importable only from tests
  - all of it validated on an M0 fixture before freezing
- dependency-cruiser:
  - no-circular
  - mobile-never-imports-relay (covers relay/src/persona)
  - pure packages may depend only on zod and fflate
  - storage natives only in ^(packages/storage|apps/mobile/src/platform/(sqlite|secure-store))/
  - testing-only-from-tests
  - SDK rules generated from adapter.json files
- Prettier, Knip, lefthook, eol=lf, .npmrc with minimumReleaseAge and onlyBuiltDependencies, .nvmrc, Renovate.
- Claude Code merge-guard hook + pnpm ship + post-push audit workflow (replaces GitHub Pro rulesets).

CONTRACTS AND CORE v0 (after M0: one batched contracts PR per day):
- Errors: result.ts, and errors/ with the STANDARDS §4.2 taxonomy plus StreamDropped, PROVIDER_POLICY, isRetryable, userMessageKey ('errors.provider.continuing' after the first token), Defect and assertNever.
- Ports: model, embedding, storage, keyvault, vector, fulltext, memory, consent, audit, backup, key-escrow, notifications, attest, entitlements, clock, idgen, logger, live-query.
- Model port details:
  - ProviderKind is a branded string
  - ModelRequest has toolChoice ('auto' | 'none' | 'required' | {name}), sampling and operatorNotes
  - Message.role is 'user' | 'assistant' only
  - image parts are base64, plus an image_ref part
- zod contracts:
  - the SSE union: meta (carries the lease), mood, delta, tool_call, safety, replace, quota (carries the seq receipt), usage, done and error (both carry contSig); unknown frames are skipped
  - RelayTurnRequest with sessionId, sessionStartedAt, step, lease and prevReceipt
  - RelayRoutes (/v1/forget-device, POST /v1/reports, POST /v1/reports/delete with the receipt in the body, /v1/tally with an anonymous proof; no /v1/classify)
  - the route table with locality, including chat.sitting, chat.sensitive (safety bucket, all tiers) and chat.vision (4 MB cap)
  - Capabilities and DataRecipient (role 'processor' | 'self')
  - privacy types Purpose, ConsentKey and the ConsentToken brand, plus the consent_event DDL from privacy spec §6.1–6.2 (at stored as INTEGER epoch ms)
  - the .sgk header, signed config, and the report payload (no email)
- JSON-Schema snapshots, fixture transcripts, the fixture provider, and the conformance-kit skeleton with goldens for:
  - mid-stream 529 → seamless continuation, no replace frame
  - forced tool choice on a provider that lacks it → a deterministic mapping, not a 400
  - a system/operator role or an unsigned continuation → InvalidRequest

MOBILE APP:
- Expo SDK 58, com.jcmazza.<codename>, runtimeVersion policy fingerprint, supportsTablet false.
- EAS Update Free channel. The first update check waits until S2 has been shown (S2 discloses it). RevenueCat is configured only when the paywall opens; S0 shows a static price plate.
- Native modules installed now (freeze Dec 14):
  - expo-sqlite (SQLCipher + FTS5), expo-secure-store, expo-crypto, react-native-quick-crypto (+ nitro-modules ≥0.36)
  - react-native-executorch (telemetry off) with the bundled embedder
  - expo-notifications, expo-background-task, expo-widgets, @expo/app-integrity, expo-age-range, expo-local-authentication, react-native-purchases, @sentry/react-native
  - @shopify/react-native-skia, react-native-reanimated, expo-haptics, expo-audio, expo-print, expo-sharing, expo-calendar, expo-localization, expo-font, expo-updates, expo-file-system
  - local-module stubs: key-escrow (W2-S1, go/no-go Dec 12) and, only if @expo/app-integrity lacks it, devicecheck-token
- Not installed in v1: @react-native-ai/*, ai@7, op-sqlite, Rive, supabase-js, apple-authentication, Google sign-in, MMKV.
- UNVERIFIED: RN 0.88 New Architecture support for every listed module. If one lags, use the plan's "drop one SDK version" rule.
- Config plugins (O):
  - Android dataExtractionRules include-only files/backup/ with disableIfNoEncryptionCapabilities; the folder stays empty until backup.os is granted
  - iOS DB excluded from backup, file protection class C
  - App Attest and age-range entitlements
  - Sentry native options (no user, no installation id, scrubbed exception.value and message, enableMemoryIntrospection false)
  - no USE_EXACT_ALARM
- Composition root wired to stub adapters through the generated adapters.manifest.ts; routes.ts and stub route groups; a (dev) gallery and bench route.
- Real DB bootstrap: DEK → PRAGMA key → cipher_version guard → migrations v0.

RELAY:
- wrangler.jsonc:
  - SQLite-backed DO classes InstallDO (single row), HouseholdDO, SpendDO, ReportDO, TallyDO
  - static assets for /v1/config, /v1/health and legal pages, so the Worker is not run for them
  - Rate Limiting binding on /register and /challenge only
  - observability.logs.invocation_logs false, head_sampling_rate 0.1
  - no KV namespace
  - production: workers_dev false with a custom-domain route; dev keeps workers.dev
- src/core:
  - HTTP and SSE encoder
  - zod entry validation (role allowlist, per-route body caps)
  - the LLM_MODE=fixture production guard
  - a content-free logger
  - one top-level try/catch that maps errors to {kind, code} and never logs .message
- /v1/turn backed by the fixture provider, a stub admit that returns a lease, and the prebuilt L0 automaton loaded as typed arrays.
- Tests on @cloudflare/vitest-pool-workers (UNVERIFIED name; check with Context7), including rowsWritten == 1 per admit. wrangler deploy --dry-run in CI.

CI (ci.yml, GitHub Actions Free, ubuntu-slim first):
- typecheck, ESLint, depcruise, Knip, Prettier, expo-doctor, gen-adapters --check, gen-ownership --check
- Vitest for packages and relay; Jest + RNTL for the app
- benches report-only on ubuntu-slim; the 15% ratio gate runs only on the self-hosted Windows runner
- contracts snapshot diff; spec-lint and spec-trace in lite mode until Dec 18
- gitleaks, semgrep CE, osv-scanner, zizmor, actionlint, pinact
- routes-locked (also fails if any chat.* device entry lacks an eval-lock record)
- the resolveChain non-empty property
- sync-anthropic-caps --check (non-blocking until W3-S1)
- bundle-secret grep; 16 KB .so alignment check on release AABs

SPECS AND ADRs:
- constitution.md with the amended C2 (limits at session admission, with grace and leases) and C3 (relay-evidenced crisis exemption with a bounded safety bucket; a 988 line on every degraded surface).
- Lite specs for SPEC-001, 003, 005, 006, 008, 009 and 014 by Dec 8.
- ADRs 0001–0012 (MADR minimal), including:
  - 0010 model port, generated adapter manifest and eval-gated swaps
  - 0011 admission, leases, session grace, crisis exemption and RevenueCat key scopes
  - 0012 Skia rig replacing Rive

SPIKES IN M0 (any native fallback must be decided before Dec 14):
1. SSE through a Worker into expo/fetch on an Android release APK.
2. SQLCipher open, wrong key and missing cipher.
3. Worker CPU for a cold /turn: lexicon load, assertion check, and streamed 400- and 2,000-token turns.
4. App Attest verify CPU on a cold Free isolate.
5. Skia rig at 60 fps on a low-end Android and an iPhone.
6. S-1 vector p95 ≤25 ms at 10k on RefDevice-A. If it fails, the post-freeze fallback is a lower N cap, else FTS-only.
7. ExecuTorch embedder on RN 0.88, including peak RSS on a 4 GB device.
8. Android backup folder empty before consent (bmgr backupnow).
W-stream week-1 spikes: background DB open while locked; Forget canary; Rate Limiting binding on Free; Maestro on Codemagic; preserved-thinking check; Haiku vs Sonnet effort; embedder recall@8 against the gte-small baseline.

DONE WHEN:
- pnpm verify is green on Windows and in CI.
- The dev build installs on the Android emulator and on an iPhone (EAS cloud build).
- The first production AAB is on the Play internal track.
- The dev relay on workers.dev answers a fixture /turn with a lease through the probation path, and rowsWritten == 1 per admit passes.
- Spikes 1–8 have recorded pass/fail, and any failure has a chosen pre-freeze fallback.
