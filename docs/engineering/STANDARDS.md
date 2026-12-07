# Slowglass engineering standards

Status: **proposed** (2026-12-06). Owner: O (orchestrator). The root configs and `packages/core` are frozen interfaces, so the files and snippets here are the *proposal* O lands in M0 (tsconfig, ESLint, dependency-cruiser, `packages/core/src/{result,errors,log}`). Adoption is recorded in ADR-0007 "Errors as values" and ADR-0008 "Module boundaries".

Companion docs: [SPEC-PROCESS.md](./SPEC-PROCESS.md) (how work starts), [ALGORITHMS.md](./ALGORITHMS.md) (hot paths and their budgets), [`docs/specs/_TEMPLATE.md`](../specs/_TEMPLATE.md).

Inputs: `docs/research/06-raw-eng-standards.md`, `06-raw-spec-dsa.md`, `06-raw-model-agnostic.md`, `06-raw-local-storage.md`, `06-raw-relay-scale.md`, `06-raw-privacy-compliance.md`, `06-raw-backup-sync.md`, `06-raw-proactive-offline.md`, `06-raw-free-stack.md`, `04-test-harness.md`. Where these disagree, this document records the decision and the reason (see §19).

Founder requirements these standards serve: (1) local-first with parity, (2) consent and privacy, (3) free-first, (4) model-agnostic, "so we should be an easy adapter", (5) humane rate limiting, (6) engineering quality. Requirement 4 drives the central rule of this file: **everything that might be swapped is a port, an adapter, a config entry and a conformance kit.**

Marking: **UNVERIFIED** means not confirmed against a primary source this session. Check those at M0 before relying on them.

---

## 0. Rules in one screen

1. Specs come before code ([SPEC-PROCESS.md](./SPEC-PROCESS.md)). A PR that adds behaviour cites requirement IDs (`SG-XXX-NNN`).
2. Expected failures are **values**: `Result<T, E>`, where `E` comes from one closed error taxonomy (§4). Bugs are thrown `Defect`s.
3. `try/catch` appears only in **boundary files** (§5). Lint enforces this.
4. Every trust boundary parses with zod and gets back a `Result` (§6).
5. Vendor SDKs (`@anthropic-ai/sdk`, `openai`, `ai`, `@react-native-ai/*`, `expo-sqlite`, `expo-secure-store`, `@sentry/*`, `react-native-purchases`…) are imported **only inside their adapter folder** (§9). "Never hard-wire Claude" is a CI check, not a convention.
6. Logs carry only typed, content-free fields. User text, notes, doses and model output never reach a log, crash report or telemetry event (§8).
7. A cloud call cannot compile without a `ConsentToken` (§14).
8. Hot-path code declares `@complexity`, `@bounds` and a budget, and has a bench plus a property test (§15, [ALGORITHMS.md](./ALGORITHMS.md)).
9. The crisis card sits outside every React error boundary. It works offline, with no model, no database and no network (§7).
10. No limiter, quota or error path cuts Hollis off mid-reply. Limits apply at session admission (with a bounded in-session grace and turn leases for tool steps), never mid-conversation (06 §5.3).
11. **Render, don't recall.** The model never types a fact the app already holds. Ledger values reach the screen only through slots rendered from the row (SPEC-023 SG-GRD-002/003).
12. Safety validators (`crisis_output`, dosing, weight praise, polarity, crisis-resource exemptions) have **no remote off switch**. They change only with an app update and an eval run (SPEC-023 §14).
13. Crisis-resource lines (988, 741741, 911, "crisis line") cannot be suppressed by user settings: House Rules banned words, topic boundaries, emoji rules and Pushback never apply to them (SPEC-023 SG-GRD-032/033/039/040).

---

## 1. Architecture and module map

Hexagonal: pure domain in the middle, ports at its edge, adapters outside, one composition root per runtime.

**The canonical tree is `docs/research/06-local-first-architecture.md` §11.1** (O generates the ownership table and the lint globs from it with `scripts/gen-ownership.ts`). The summary below follows it exactly.

```
apps/mobile/                         Expo SDK 58 app (device runtime: Hermes)
  app/                               expo-router routes. Thin: import feature public APIs only
  src/features/<name>/               chat, notebook, rituals, errands, onboarding, privacy, settings,
    index.ts                         customization, paywall, proactive, safety, home (gamification later)
    ui/ model/ data/                 private to the feature
  src/shared/{ui,lib}/               cross-feature, imports no feature
  src/platform/<capability>/         device adapters: sqlite, secure-store, key-escrow, embedder, models/<id>,
                                     notifications, background-task, widgets, attest, purchases, telemetry, backup-targets
  src/composition/                   composition root (O-owned); imports the generated adapters.manifest.ts
relay/                               Cloudflare Worker (stateless relay; workerd runtime)
  src/adapters/llm/<id>/             hosted model adapters (anthropic, openai-compat, fixture; _shared/ stream encode)
  src/admission/  src/do/            tokens, buckets, leases, breaker; InstallDO, HouseholdDO, SpendDO, ReportDO, TallyDO
  src/safety/  src/persona/          relay L0 in/out + L2 subrequest; persona segments built from packages/persona-artifacts
  src/index.ts                       entry boundary: handler(req, env, deps)
  config/models.ts                   relay model allowlist (O)
packages/
  contracts/                         zod 4 schemas, branded IDs, SSE events, RelayRoutes, route table, privacy types
  core/                              Result, errors, ports, logger, shared hot primitives (src/hot/), llm/ router, proactive/
  companion-brain/                   prompt planning + packing, prompt profiles, tool loop, anti-repetition,
                                     crisis lexicon, errand policy. Pure TS
  memory/                            retrieval ranking (rank.ts), JsQuantizedIndex, tombstones, extraction schema, patterns
  storage/                           SqlDriver/KeyVault/FullTextIndex adapters (expo-sqlite), schema, migrations, outbox repo
  backup-core/                       .sgk format, chunked AEAD, restore planner. Pure TS, Node-testable
  privacy/                           consent ledger, ConsentToken mint (only minter), disclosure timer, policy/label generators
  persona-artifacts/                 versioned persona sources → relay segments + device persona cards
  design-system/  character/         tokens + primitives; Skia/Reanimated Hollis rig (replaces Rive)
apps/web/                            static legal pages (privacy policy, MHMDA policy, crisis protocol)
evals/  .maestro/  docs/{adr,specs,engineering,perf}/
```

Dependency direction (enforced in §9):

```
routes → features → shared            features → @slowglass/{core,contracts,companion-brain,memory,privacy}
composition → features, platform, packages/storage      platform → core (implements ports)
companion-brain, memory, privacy → core, contracts       core → contracts      contracts → zod only
relay/src/index.ts → relay/src/* → core, contracts, companion-brain/safety (crisis lexicon only)
apps/mobile ↛ relay/** (including relay/src/persona)
```

`core` and `companion-brain` import nothing that touches I/O. They run identically under Hermes, workerd and Node (Vitest), which is what makes them cheap to test and benchmark.

### 1.1 Ports (the full list)

| Port | Lives in | Default adapter | Other adapters (one folder each) |
|---|---|---|---|
| `ModelProvider` | `core/src/ports/model.ts` | `RelayModelProvider` (device) / `AnthropicAdapter` (relay) | `OpenAICompatAdapter` (vLLM, Ollama, self-hosted fine-tune, Workers AI), `AiSdkBridgeAdapter` (Apple Foundation Models, Gemini Nano, llama.rn), `FixtureProvider` |
| `Embedder` | `core/src/ports/embedder.ts` | `ExecuTorchMiniLM` (on device) | `RelayEmbedder` (stateless hosted) |
| `SqlDriver`, `KeyVault` | `core/src/ports/storage.ts` | `ExpoSqliteDriver` (SQLCipher + FTS5), `SecureStoreKeyVault` | `OpSqliteDriver` (v1.1 option; native, not installed in v1) |
| `VectorIndex` | `core/src/ports/vector-index.ts` | `JsQuantizedIndex` (int8 + 1-bit) | `NativeKernelIndex`, `SqliteVecIndex` |
| `FullTextIndex` | same | `Fts5Index` | — |
| `MemoryRepository`, `LedgerRepository`, `ConsentLedger`, `AuditLog`, `Outbox` | `core/src/ports/repos.ts` | SQLite implementations | in-memory fakes in `core/testing` |
| `LocalNotifier` | `core/src/ports/notifier.ts` | `ExpoNotifications` | fake |
| `BackupTarget`, `KeyEscrow` | `core/src/ports/backup.ts` | Keepsake file / Android Auto Backup (opt-in); iCloud Keychain / Block Store (if the escrow module makes the freeze, else `none`) | iCloud Drive (flag off), Google Drive appData (v1.1) |
| `Attestor` | `core/src/ports/attest.ts` | `@expo/app-integrity` wrapper | probation (none) |
| `Entitlements` | `core/src/ports/entitlements.ts` | RevenueCat | StoreKit 2 / Play Billing via relay |
| `LogSink` | `core/src/log/` | Console (dev), RingBuffer, Sentry (consent-gated) | none |
| `Clock`, `IdGen`, `Random` | `core/src/ports/runtime.ts` | system | seeded fakes (deterministic tests and benches) |
| `LiveQuery<T>` | `core/src/ports/live-query.ts` | driver table-change hooks | fake |
| `GuardrailPipeline` (SPEC-023) | `core/src/ports/guard.ts` | `companion-brain/src/guard` Guard (decorates any `ModelProvider`, which stays unchanged) | observe-mode Guard (evals) |
| `ClaimVerifier` (SPEC-023) | `core/src/ports/guard.ts` | `rule-only` (returns `CapabilityMissing` ⇒ skipped) | on-device NLI (v1.1 spike, behind `guard_post_verifier`) |
| `MemoryWriteGate` (SPEC-023) | `core/src/ports/guard.ts` | rule gate in `companion-brain/src/guard` | fake |
| `Connectivity` (SPEC-025) | `core/src/ports/connectivity.ts` | NetInfo link events + direct-fetch `/v1/health` probe (`platform/net`) | `FaultyTransport` / fake (tests) |

### 1.2 "Easy adapter": what adding a provider costs

Adding any adapter (a new LLM, embedder, storage driver or backup target) is exactly:

1. One folder: `<adapter-root>/<id>/` with `index.ts` exporting a factory `create<Id>(cfg: unknown, deps): Result<Port, ValidationError>` and an `adapter.json` (`{providerKind, runtime, sdkPackages}`). The factory parses `cfg` with the adapter's own zod schema.
2. A capability descriptor (models: `Capabilities`, 06 §4.2), plus a `DataRecipient` (privacy spec §6.1) for anything that sends data off the device.
3. One config entry (`relay/config/models.ts` or `apps/mobile/src/config/device-models.ts`) and, for a new chain, a route-table entry with its `locality` (`packages/contracts/src/routes/routes.ts`).
4. Recorded fixtures that pass the shared **conformance kit** for the port (`@slowglass/core/testing`).
5. Model adapters also need an `evals/eval-lock.json` entry and a passing eval run (SPEC-PROCESS §11). New data recipients also need a consent and privacy-policy update.

`scripts/gen-adapters.ts` regenerates `adapters.manifest.ts` (the `ProviderKind` registry imported by the composition roots) and the SDK import rules from every `adapter.json`, so no hand-edited frozen file changes. The acceptance test `adapter-swap.e2e` (06 §4.6) proves it. If a change outside those files is needed, the port is wrong: propose a port change to O instead.

---

## 2. Design patterns (where each one is used)

| Pattern | Where | Rule |
|---|---|---|
| Ports and adapters | every I/O edge (§1.1) | Domain code imports ports, never adapters |
| Composition root | `apps/mobile/src/composition`, `relay/src/index.ts` | The only place that knows concrete adapters (§10) |
| Strategy | model routing, prompt profiles per model family, vector index choice | Chosen by config, never by `if (provider === 'anthropic')` |
| Chain of Responsibility | model fallback chain | Pure `resolveChain()` plus `FallbackExecutor` |
| Decorator | retry, timing, circuit breaker, redacting logger around a `ModelProvider` | Decorators wrap the port; adapters stay naive |
| Circuit Breaker | per `(provider, model)`; global spend breaker | Ring buffers, O(1) per event |
| Repository | every table group | Returns `Result`; no SQL outside `packages/storage` and repository files |
| Outbox / Command | network-bound commands (chat turns, reports, backup uploads) | UUIDv7 idempotency keys |
| State machine | chat turn, onboarding, consent, outbox row, Hollis rig moods | Explicit `type State = …` unions with an exhaustive `transition()` |
| Event log + projection | `domain_event` table; gamification later | New features project over events; no migration of old tables |
| Abstract Factory | adapter registry keyed by `providerKind` | `MODEL_FACTORIES` is generated into `adapters.manifest.ts` from `adapter.json` files; `ProviderKind` is a branded string validated against it |
| Template Method | conformance kits | One kit, run against every adapter |

Banned: service locators, module-level mutable singletons (outside composition and adapter caches), inheritance hierarchies for domain types, decorators (`@Injectable`), `reflect-metadata`, TS `enum`, `namespace`, and constructor parameter properties (`erasableSyntaxOnly` rejects the last three).

---

## 3. TypeScript

TypeScript 6.x, whichever version `npx expo install typescript` pins. Not TS 7: it ships no compiler API yet and `typescript-eslint@8.74` peers on `<6.1.0` (registry, checked 2026-12-06).

```jsonc
// tsconfig.base.json (root, O-owned). apps/mobile extends "expo/tsconfig.base" and then this.
{
  "compilerOptions": {
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "noPropertyAccessFromIndexSignature": true,
    "noImplicitOverride": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "useUnknownInCatchVariables": true,
    "allowUnreachableCode": false,
    "noUncheckedSideEffectImports": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "erasableSyntaxOnly": true,
    "moduleResolution": "bundler",
    "module": "esnext",
    "moduleDetection": "force",
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": []
  }
}
```

UNVERIFIED at M0: that `expo/tsconfig.base` (SDK 58) accepts these flags without conflicting `module` or `customConditions`; and that Expo still inlines `EXPO_PUBLIC_*` only on dot access, which collides with `noPropertyAccessFromIndexSignature`. The workaround is to declare each key in `env.d.ts` and read env only in `composition/config.ts`.

Typing rules:
- **No `any`.** Use `unknown` at boundaries and parse it.
- **No `as` casts** outside tests and `packages/contracts` (`@typescript-eslint/consistent-type-assertions: never`). No non-null `!`. Use `invariant()` when an invariant really holds.
- **Literal unions or `z.enum`, never TS `enum`.** Use `as const` objects for lookup tables.
- **Exhaustive tables** use `satisfies Record<Union, V>`. Adding a union member then fails to compile at every table.
- **Branded IDs and units** come only from zod `.brand()` in `contracts`: `TurnId`, `NoteId`, `InstallId`, `HouseholdId`, `ProviderId`, `ModelKey`, `RouteId`, `UsdMicros`, `TokenCount`, `EpochMs`, `LocalDate`. Money is always integer micro-dollars and time is integer epoch ms, so there is no float drift in buckets or ledgers.
- `readonly` everywhere in contracts and domain types (`Readonly<…>`, `readonly T[]`). Use `Object.freeze` only on singletons (container, config), never on hot-path data.
- Use `satisfies` for config objects so literal types survive.

```ts
// packages/contracts/src/ids.ts
import * as z from 'zod';
const uuidV7 = z.uuid({ version: 'v7' });            // UNVERIFIED signature in zod 4.6; check at M0
export const TurnId = uuidV7.brand<'TurnId'>();       export type TurnId = z.infer<typeof TurnId>;
export const NoteId = uuidV7.brand<'NoteId'>();       export type NoteId = z.infer<typeof NoteId>;
export const ProviderId = z.string().regex(/^[a-z0-9-]{2,32}$/).brand<'ProviderId'>();
export type ProviderId = z.infer<typeof ProviderId>;
export const UsdMicros = z.int().nonnegative().brand<'UsdMicros'>();
export type UsdMicros = z.infer<typeof UsdMicros>;
```

---

## 4. Result type and error taxonomy

### 4.1 `Result` (hand-rolled, zero dependencies)

Decision: write our own (~80 lines). neverthrow has had no release since 8.2.0 (2025-02-21). Effect 4 is a paradigm with Hermes workarounds. The fallback is `better-result@3.0.1`, which is ESM-only (friction with jest-expo). Evidence is in `06-raw-eng-standards.md` §1.

```ts
// packages/core/src/result.ts — the only Result implementation in the repo
export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E> = { readonly ok: false; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;
export type AsyncResult<T, E> = Promise<Result<T, E>>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });
export const OK_VOID: Ok<void> = Object.freeze({ ok: true, value: undefined });

export const map = <T, U, E>(r: Result<T, E>, f: (t: T) => U): Result<U, E> => (r.ok ? ok(f(r.value)) : r);
export const mapErr = <T, E, F>(r: Result<T, E>, f: (e: E) => F): Result<T, F> => (r.ok ? r : err(f(r.error)));
export const andThen = <T, U, E, F>(r: Result<T, E>, f: (t: T) => Result<U, F>): Result<U, E | F> =>
  r.ok ? f(r.value) : r;
export const unwrapOr = <T, E>(r: Result<T, E>, fallback: T): T => (r.ok ? r.value : fallback);

/** Boundary helper: the only sanctioned way to turn a rejecting promise into a Result. */
export async function fromPromise<T, E>(run: () => PromiseLike<T>, onReject: (cause: unknown) => E): AsyncResult<T, E> {
  try { return ok(await run()); } catch (cause) { return err(onReject(cause)); }
}
/** Boundary helper for synchronous throwers (JSON.parse, native module calls). */
export function fromThrowable<T, E>(run: () => T, onThrow: (cause: unknown) => E): Result<T, E> {
  try { return ok(run()); } catch (cause) { return err(onThrow(cause)); }
}
/** First Err wins. O(n) time, O(n) space. */
export function all<T, E>(rs: readonly Result<T, E>[]): Result<T[], E> {
  const out: T[] = [];
  for (const r of rs) { if (!r.ok) return r; out.push(r.value); }
  return ok(out);
}
```

House style:
1. A function that can fail in an **expected** way returns `Result`/`AsyncResult`. Its `E` is the narrowest union of codes it can actually produce, e.g. `Result<Note, StorageError | DomainError<'NoteNotFound'>>`. Only boundaries widen to `AppError`.
2. Compose with early return: `if (!r.ok) return r;`. Use `map`/`andThen` only for short pipelines. No generator DSL.
3. `no-floating-promises` and `no-misused-promises` are errors, so an `AsyncResult` cannot be silently dropped.
4. Never put a `Result` in React state. Hooks unwrap it into `{ status, data, error }` view-models.

### 4.2 The taxonomy

Plain readonly objects, not `Error` subclasses: they serialize across SSE, the Worker, native bridges and backups, need no `instanceof`, and are safe to log by `kind`/`code`. `cause` is kept for local debugging and **never** serialized or logged.

This unifies the codes proposed in the model, storage, on-device, relay and privacy research into one closed union.

```ts
// packages/core/src/errors/taxonomy.ts
import type { ProviderId, ModelKey, TurnId, RecipientId, EpochMs } from '@slowglass/contracts';

export type ValidationCode = 'SchemaMismatch' | 'OutOfRange' | 'Malformed' | 'UnsupportedVersion';
export type StorageCode =                                   // SqlDriver / KeyVault / repositories
  | 'CipherUnavailable' | 'WrongKeyOrCorrupt' | 'DeviceLocked' | 'KeyMissing' | 'KeyInvalidated'
  | 'MigrationFailed' | 'DiskFull' | 'Busy' | 'Constraint' | 'TombstoneBlocked' | 'NotFound';
export type NetworkCode = 'Offline' | 'Timeout' | 'HttpStatus' | 'ProtocolError' | 'AttestationFailed' | 'TokenExpired';
export type ProviderCode =                                  // normalized across EVERY model adapter
  | 'RateLimited' | 'Overloaded' | 'Unavailable' | 'Timeout' | 'QuotaExhausted' | 'ContextOverflow'
  | 'CapabilityMissing' | 'DeviceModelUnavailable' | 'NotForeground' | 'ContentFiltered'
  | 'OutputInvalid' | 'StreamDropped' | 'InvalidRequest' | 'Auth' | 'AdapterBug';
export type PlatformCode = 'PermissionDenied' | 'NativeModuleMissing' | 'NotSupported' | 'ExactAlarmDenied';
export type ConsentCode = 'ConsentMissing' | 'ConsentRevoked' | 'DisclosureChanged' | 'AgeNotConfirmed';
export type SafetyCode = 'PolicyBlocked' | 'InjectionSuspected' | 'ErrandTierDenied'
  | 'MemoryWriteRejected';                                  // SPEC-023 memory write gate; silent, counters only
export type DomainCode =
  | 'NoteNotFound' | 'NoteImmutable' | 'ShotLogConflict' | 'ScheduleInvalid' | 'MandatoryOverflow'
  | 'AllowanceDeferred' | 'FeatureLocked' | 'PersonaVersionPinned' | 'BackupVersionUnsupported' | 'HouseholdMoved';
export type CancelReason = 'user' | 'unmount' | 'superseded' | 'timeout' | 'background';
export type Boundary = 'http' | 'sse' | 'db' | 'kv' | 'secure-store' | 'route-params' | 'notification'
  | 'backup-import' | 'model-output' | 'tool-args' | 'native' | 'env' | 'worker-request'
  | 'content-bundle';                                       // SPEC-023 Reference Shelf / guard pattern bundles

type E<K extends string, C extends string, X = object> = Readonly<{ kind: K; code: C; cause?: unknown } & X>;
export type ValidationError = E<'validation', ValidationCode, { boundary: Boundary; paths: readonly string[] }>;
export type StorageError    = E<'storage', StorageCode, { table?: string; from?: number; to?: number }>;
export type NetworkError    = E<'network', NetworkCode, { status?: number }>;
export type ProviderError   = E<'provider', ProviderCode, {
  providerId: ProviderId; modelKey: ModelKey; retryAfterMs?: number; afterFirstToken: boolean }>;
export type PlatformError   = E<'platform', PlatformCode>;
export type ConsentError    = E<'consent', ConsentCode, { recipientId?: RecipientId }>;
export type SafetyError     = E<'safety', SafetyCode, { turnId?: TurnId }>;
export type DomainError<C extends DomainCode = DomainCode> = E<'domain', C, { retryAt?: EpochMs }>;
export type CancelledError  = Readonly<{ kind: 'cancelled'; reason: CancelReason }>;

export type AppError = ValidationError | StorageError | NetworkError | ProviderError | PlatformError
  | ConsentError | SafetyError | DomainError | CancelledError;

/** A bug or broken invariant. Thrown, never returned. Caught by error boundaries and global handlers. */
export class Defect extends Error { override readonly name = 'Defect'; }
export function invariant(cond: unknown, msg: string): asserts cond { if (!cond) throw new Defect(msg); }
export function assertNever(x: never): never { throw new Defect(`Unhandled variant: ${String(x)}`); }
```

What is **not** an error:
- A **refusal** is a `finish` event with `reason: 'refusal'`. The router escalates (Haiku → Sonnet) or answers in character.
- A **crisis detection** is the SSE `safety` event plus the local crisis card. That is normal control flow. `SafetyError` exists only for refused operations, such as an errand tier denial.
- **Cancellation** (`kind: 'cancelled'`) never counts as a failure. It never trips a breaker, never retries and is never reported.
- **Guard outcomes** (SPEC-023): withholding, swapping, abstaining and correcting a sentence are control flow, not errors. There is no `OutputBlocked` code. They show as Hollis's authored lines, never as "content filtered".

Branded IDs used by error UX: `SupportRef` (`packages/contracts/src/ids.ts`, SPEC-025 §6.1) is a 6-character Crockford reference, stored only in the on-device ring buffer and the only identifier ever shown to the user.

### 4.3 Policies are exhaustive tables, defined once

Retry, fallback, user copy and severity are each decided in exactly one place. `satisfies Record<…>` makes a missing code a compile error.

```ts
// packages/core/src/errors/policy.ts
type ProviderPolicy = Readonly<{ retrySameModel: 'never' | 'once-before-first-byte'; fallback: boolean; breaker: boolean }>;

export const PROVIDER_POLICY = {
  RateLimited:            { retrySameModel: 'once-before-first-byte', fallback: true,  breaker: true  },
  Overloaded:             { retrySameModel: 'once-before-first-byte', fallback: true,  breaker: true  },
  Unavailable:            { retrySameModel: 'once-before-first-byte', fallback: true,  breaker: true  },
  Timeout:                { retrySameModel: 'once-before-first-byte', fallback: true,  breaker: true  },
  QuotaExhausted:         { retrySameModel: 'never', fallback: true,  breaker: false },  // e.g. Apple PCC daily quota
  ContextOverflow:        { retrySameModel: 'never', fallback: true,  breaker: false },
  CapabilityMissing:      { retrySameModel: 'never', fallback: true,  breaker: false },
  DeviceModelUnavailable: { retrySameModel: 'never', fallback: true,  breaker: false },
  NotForeground:          { retrySameModel: 'never', fallback: true,  breaker: false },  // Gemini Nano in background
  ContentFiltered:        { retrySameModel: 'never', fallback: true,  breaker: false },  // on-device guardrails → cloud twin
  OutputInvalid:          { retrySameModel: 'once-before-first-byte', fallback: true, breaker: false },
  StreamDropped:          { retrySameModel: 'never', fallback: true,  breaker: true  },  // partial kept; checkpoint-signed continuation follows (SPEC-025)
  InvalidRequest:         { retrySameModel: 'never', fallback: false, breaker: false },  // our bug: alert, never loop
  Auth:                   { retrySameModel: 'never', fallback: true,  breaker: true  },
  AdapterBug:             { retrySameModel: 'never', fallback: false, breaker: true  },
} as const satisfies Record<ProviderCode, ProviderPolicy>;

export function isRetryable(e: AppError): boolean {
  switch (e.kind) {
    case 'provider': return PROVIDER_POLICY[e.code].retrySameModel !== 'never' && !e.afterFirstToken;
    case 'network':  return e.code === 'Offline' || e.code === 'Timeout'
                         || (e.code === 'HttpStatus' && (e.status === 429 || (e.status ?? 0) >= 500));
    case 'storage':  return e.code === 'Busy';
    case 'validation': case 'platform': case 'consent': case 'safety': case 'domain': case 'cancelled':
      return false;
    default: return assertNever(e);
  }
}

/** Thin wrapper (SPEC-025 §6.1): the error-copy catalogue decides; raw messages never reach the UI.
 *  resolveCatalogueId (packages/core/src/errors/catalogue.ts) is pure, O(1) and exhaustive over every AppError kind/code. */
export function userMessageKey(e: AppError, ctx: CopyContext): CatalogueId | 'SILENT' {
  return resolveCatalogueId(e, ctx);
}
```

The catalogue (SPEC-025 §6.7.7–6.7.8) is the single source for user-facing error copy:
- `ERROR_COPY` (`satisfies Record<CatalogueId, ErrorCopySpec>`) and `COPY_BY_STATE` (one entry per `TurnState['s']`) are checked for completeness at compile time, plus a property test over generated errors (SPEC-025 P5).
- Notable mappings:
  - network `HttpStatus` 413, and validation `OutOfRange` on the letter or turn body at `http`/`sse`/`worker-request`, → **CHAT-06** (letter too long; the letter is kept whole).
  - Cloudflare 1027 → **SRV-01b** (back after the next 00:00 UTC).
  - provider `StreamDropped` → CHAT-02, then CHAT-03 once retries are exhausted or the checkpoint has expired.
  - safety `MemoryWriteRejected` and validation at `content-bundle` → SILENT.
- **Any waiting or held state of a turn holding a `priority: 'safety'` letter maps to CHAT-07**, which overrides every other state copy (SPEC-025 SG-ERR-032).
- Rollout flag `err_catalogue_v1`: when off, the legacy `errors.*` keys are used.

Mapping rules for adapters:
- Each adapter maps its SDK's errors **once**, in its boundary file, into the taxonomy. Examples: Anthropic `RateLimitError` → `RateLimited{retryAfterMs}`; `OverloadedError` (529) → `Overloaded`; `EnforcedSpendLimitReachedError` → `QuotaExhausted` (and the relay trips the spend breaker to L3); Apple guardrail → `ContentFiltered`; a background Gemini Nano call → `NotForeground`; `SQLITE_BUSY` → `Busy`; `SQLITE_NOTADB` → `WrongKeyOrCorrupt`.
- Router, retry, fallback and breaker code never sees a vendor-specific shape. That is what keeps adapters cheap to add.
- Vendor SDK retries are **off** (`maxRetries: 0`). One provider-neutral `RetryPolicy` in `core` owns all retries, so every adapter behaves the same (§19, decision D3).

---

## 5. try/catch only at boundaries

Expected failures travel as `Result`. Exceptions are converted to values at a small set of boundary files and nowhere else.

| Boundary | Files (glob) | What it catches | Converts to |
|---|---|---|---|
| Adapter | `**/platform/**`, `relay/src/adapters/**`, `packages/storage/**` | SDK throws, native module rejections, iterator errors | taxonomy codes; `stream()` never throws |
| Worker entry | `relay/src/index.ts` | anything unexpected, in **one** top-level try/catch around `fetch` | SSE `error` frame + correlation id; `{kind, code}` only, never `.message` (V8 `JSON.parse` errors quote input); `SyntaxError` → `OutputInvalid` with paths only; never re-thrown |
| Route | `apps/mobile/app/**/_layout.tsx` and the `ErrorBoundary` exports | render-time throws | fallback UI (§7) |
| Parse | `packages/core/src/validate.ts` (`parseAt`, `parseJsonAt`) | `JSON.parse`, zod | `ValidationError` |
| Result helpers | `packages/core/src/result.ts` | `fromPromise`, `fromThrowable` | caller-supplied mapper |
| Composition | `apps/mobile/src/composition/**` | startup failures (missing cipher, bad env) | fatal `Defect` → boot error screen with crisis card |

Lint (full config in §9):

```js
'no-restricted-syntax': ['error',
  { selector: 'TryStatement', message: 'try/catch only in boundary files; use fromPromise/fromThrowable → Result.' },
  { selector: 'TSEnumDeclaration', message: 'Use an `as const` object + literal union, or z.enum.' },
  { selector: "CallExpression[callee.object.name='JSON'][callee.property.name='parse']", message: 'Use parseJsonAt() (Result + zod).' }],
// in packages/{core,contracts,companion-brain,backup-core}: eslint-plugin-functional
'functional/no-throw-statements': 'error',   // except errors.ts (Defect helpers)
```

Rules:
- Inside a boundary, keep the `try` body to **one call** (the SDK or native call), and map the error immediately. No business logic inside `try`.
- `finally` is fine for releasing resources (locks, DB statements, AbortControllers).
- **Abort handling:** don't rely on `DOMException`, `signal.reason` or `signal.throwIfAborted()` on Hermes (reports say they are missing; UNVERIFIED). `core/abort.ts` provides `isAbort(cause, signal)`, `anySignal(...signals)` and `timeoutSignal(ms)` with feature detection, and maps aborts to `CancelledError`. **`isAbort` checks `signal.aborted` first**, because `expo/fetch` rejects an abort with a `FetchError`, not an `AbortError`. An abort is classified by which signal fired, never by the error's name (SPEC-025 SG-NET-014/015).
- **Global handlers:** a thrown `Defect` in an event handler reaches the global handler, which reports it (consent-gated) and shows a quiet toast. We don't call `ErrorUtils.setGlobalHandler` ourselves; Sentry installs one (UNVERIFIED default, check at M0). If telemetry consent is off, a minimal handler only writes to the ring buffer.

---

## 6. Validation at every trust boundary

zod `4.6.7`. `z.config({ jitless: true })` is set explicitly in `core/src/validate.ts`: Workers block `new Function`, reports say Hermes has none (UNVERIFIED), and the setting keeps dev (V8) and prod (Hermes) on the same code path.

```ts
// packages/core/src/validate.ts (a boundary file)
import * as z from 'zod';
import { ok, err, fromThrowable, type Result } from './result';
import type { ValidationError, Boundary } from './errors/taxonomy';

z.config({ jitless: true });

export function parseAt<S extends z.ZodType>(schema: S, input: unknown, boundary: Boundary): Result<z.output<S>, ValidationError> {
  const r = schema.safeParse(input);
  return r.success
    ? ok(r.data)
    : err({ kind: 'validation', code: 'SchemaMismatch', boundary,
            paths: r.error.issues.map((i) => i.path.join('.')) }); // paths only — never values
}

export function parseJsonAt<S extends z.ZodType>(schema: S, text: string, boundary: Boundary): Result<z.output<S>, ValidationError> {
  const j = fromThrowable(
    // eslint-disable-next-line no-restricted-syntax -- the one sanctioned JSON.parse
    (): unknown => JSON.parse(text),
    (): ValidationError => ({ kind: 'validation', code: 'Malformed', boundary, paths: [] }));
  return j.ok ? parseAt(schema, j.value, boundary) : j;
}
```

| Boundary | Trust | Rule |
|---|---|---|
| Relay SSE events (device side) | untrusted network | One `z.discriminatedUnion('type', …)`. Unknown event types are logged by code and **skipped**, never fatal, so old apps survive new relays |
| Worker request bodies, headers, attestation payloads | hostile | Parse before anything else. 400 with a typed error body |
| Model output (structured output, extraction triples, mood tags) | untrusted (prompt injection) | Strict schemas. The extractor rejects imperatives and role words; field text ≤ 200 chars |
| Tool-call arguments, any provider | hostile | Parse before policy-tier evaluation. Failure → `ProviderError{code:'OutputInvalid'}` |
| On-device model and native module returns | semi-trusted | Bridges can return `null` or a changed shape after OS updates |
| Backup import (`.sgk`) | hostile | Version field, size caps, `.strict()`, migrate-then-parse. Unknown sections are kept verbatim |
| SQLite rows | trusted after write | Parse **on write**. On read, parse only during migration, import and restore. Rows carry `schema_version` |
| SecureStore / KV / persisted Zustand slices | trusted-ish | Versioned. On parse failure reset that slice; never crash |
| Route params, deep links, notification payloads | untrusted | Parse into branded IDs |
| Env / config | build-time | Parse once in the composition root. Failure is a `Defect` (fail fast) |

Contracts use `.exactOptional()` / `.exactPartial()` so inferred types match `exactOptionalPropertyTypes`. `z.toJSONSchema()` snapshots are the machine-readable half of every spec (SPEC-PROCESS §5).

---

## 7. React error boundaries

Boundaries catch **render** errors. Event-handler and async errors travel as `Result` and render inline states from the error-copy catalogue (`userMessageKey(e, ctx)` → `resolveCatalogueId`, §4.3).

Placement:
1. **Root `app/_layout.tsx`**, the last resort: static painted Hollis with the catalogue copy **UNK-02** ("Slowglass couldn't start properly"; plain register, support reference), Restart, and "Share diagnostics" (the user can read the ring-buffer export before sharing).
2. **One boundary per route group**, showing catalogue copy **UNK-01** ("This screen stopped working"; flavour "The glass has fogged. Let's wipe it."; Reload · Get help): `(onboarding)`, `(home)`, `(chat)`, `(notebook)`, `(rituals)`, `(errands)`, `(settings)`, `(paywall)`. Use per-screen `export function ErrorBoundary({ error, retry })` via one shared component. Avoid the `unstable_*` navigator props.
3. **Component boundaries** (`react-error-boundary@6.1.6`) around:
   - the Hollis rig (Skia/Reanimated). Fallback: the static PNG for the current mood;
   - **each** chat letter renderer, so one malformed message cannot blank the transcript;
   - the Week Dial chart and each card-like widget.
4. **The crisis entry point (988 / 741741 / 911) is rendered by the root layout outside every boundary.** It needs no network, model or database. A Maestro flow force-throws inside chat and asserts the crisis affordance is still visible.

```tsx
// apps/mobile/src/shared/ui/route-error-boundary.tsx
import type { ErrorBoundaryProps } from 'expo-router';
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { telemetry } = useDeps();
  useEffect(() => { telemetry.captureDefect(error); }, [error, telemetry]); // a shown fallback counts as "handled": report explicitly
  return <FoggedGlass onRetry={retry} testID="route-error" />;
}
// apps/mobile/app/(chat)/index.tsx
export { RouteErrorBoundary as ErrorBoundary } from '@/shared/ui/route-error-boundary';
```

`telemetry.captureDefect` records the error name and stack only (stacks hold code locations, not user content). It is a no-op until telemetry consent is granted.

---

## 8. Logging and redaction

A hand-rolled `Logger` port with a **typed event catalog**. Privacy comes from the types: an attribute can be a number, a boolean, `null`, a branded ID or a string *literal* union. A wide `string` is rejected at compile time, so message text, note text, names and doses cannot be passed at all.

```ts
// packages/core/src/log/events.ts — adding an event is a reviewed contract change
import type { TurnId, ProviderId, ModelKey, NoteId, RouteId } from '@slowglass/contracts';
import type { AppError } from '../errors/taxonomy';

export interface LogEvents {
  'app.start':              { coldStartMs: number };
  'chat.turn.start':        { turnId: TurnId; route: RouteId; locality: 'device' | 'relay' };
  'chat.turn.first_token':  { turnId: TurnId; ttftMs: number };
  'chat.turn.end':          { turnId: TurnId; outTokens: number; finished: boolean };
  'provider.retry':         { providerId: ProviderId; modelKey: ModelKey; attempt: number; delayMs: number };
  'provider.fallback':      { from: ModelKey; to: ModelKey; code: ProviderErrorCodeLiteral };
  'memory.retrieve':        { candidates: number; returned: number; ms: number; vecAvailable: boolean };
  'memory.forget':          { noteId: NoteId; versions: number; ms: number };
  'notify.reconcile':       { desired: number; pending: number; scheduled: number; cancelled: number };
  'error':                  { kind: AppError['kind']; code: string & { readonly __errCode: true } };
  // SPEC-025 (connectivity and errors)
  'net.reach.change':       { from: Reach['kind']; to: Reach['kind'] };
  'net.pause':              { cause: 'failures' | 'retry-after' | 'cf-daily'; pausedMs: number };
  'chat.turn.state':        { turnId: TurnId; from: TurnState['s']; to: TurnState['s'] };
  'chat.turn.drop':         { turnId: TurnId; phase: 'pre_first_byte' | 'mid_stream'; link: LinkKind; slow: boolean };
  'chat.turn.continue':     { turnId: TurnId; attempt: number; fromSeq: number };
  'copy.shown':             { id: CatalogueId; repeat: boolean };
  // SPEC-023 (guard counters; rule ids, profiles, routes and sources are literal unions, never text)
  'guard.withheld':         { rule: GuardRuleId; profile: GuardProfile; route: RouteId };
  'guard.correction':       { rule: GuardRuleId };
  'guard.abstain':          Record<string, never>;
  'guard.injection':        { source: ItemSource };
  'guard.memgate':          { reason: GateRejectReason };
  'guard.promptLeak':       Record<string, never>;      // plus guard.promptLeak.unarmed when the canary is missing
  'guard.degraded':         Record<string, never>;
  'guard.emojiStripped':    Record<string, never>;
  'guard.uncertain':        Record<string, never>;
  'l2.output.skipped':      Record<string, never>;      // relay: output L2 labels timed out (3 s cap)
}
type ProviderErrorCodeLiteral = Extract<AppError, { kind: 'provider' }>['code'];

type Safe = number | boolean | null | TurnId | ProviderId | ModelKey | NoteId | RouteId;
type IsLiteral<T> = T extends string ? (string extends T ? false : true) : false;
type CheckAttrs<A> = { [P in keyof A]: A[P] extends Safe ? A[P] : IsLiteral<A[P]> extends true ? A[P] : never };
export type CheckedLogEvents = { [K in keyof LogEvents]: CheckAttrs<LogEvents[K]> };
// Compile-time guard: fails if any attribute is a wide `string`.
type _Guard = LogEvents extends CheckedLogEvents ? true : never;
export const LOG_CATALOG_IS_SAFE: _Guard = true;

export interface Logger {
  debug<K extends keyof LogEvents>(event: K, attrs: Readonly<LogEvents[K]>): void;
  info<K extends keyof LogEvents>(event: K, attrs: Readonly<LogEvents[K]>): void;
  warn<K extends keyof LogEvents>(event: K, attrs: Readonly<LogEvents[K]>): void;
  error(e: AppError | Defect): void; // records kind + code (+ stack for Defect). Never message, cause or values.
}
export interface LogSink { write(rec: Readonly<LogRecord>): void }
```

Sinks (each one file, chosen in the composition root):
- `ConsoleSink`: dev builds only. `no-console` is an error everywhere else.
- `RingBufferSink`: 256 records, fixed array plus head index, O(1) write. Backs "Share diagnostics", which the user reads before sending.
- `SentrySink`: breadcrumbs from catalog events, `captureException` for `Defect`. Registered **only after telemetry consent**.
- Relay: `WorkersLogSink`, one JSON line per catalog event to Workers Logs. Same catalog, so prompts and replies never appear. Workers Logs are on by default with invocation logs that carry request/response details and `head_sampling_rate` 1 [V https://developers.cloudflare.com/workers/observability/logs/workers-logs/], so `relay/wrangler.jsonc` sets `observability.logs.invocation_logs: false` and `head_sampling_rate: 0.1`, and no credential (session token, report receipt) ever travels in a URL.

### 8.1 Redaction rules (normative)

| # | Rule | Enforced by |
|---|---|---|
| R1 | No user-authored or model-generated text in any log, breadcrumb, metric, crash report, notification payload or URL | `LogEvents` types; privacy canary E2E |
| R2 | Errors are logged as `kind` + `code` + IDs. Never `message`, `cause` or SDK error bodies, which can echo prompts | `Logger.error` signature |
| R3 | Validation errors carry field **paths**, never values | `parseAt` |
| R4 | `InstallId` and `HouseholdId` are never logged in plaintext off the device. The relay logs an HMAC of the install ID; `HouseholdId` is never logged anywhere | Relay logger type; lint on `HouseholdId` in log calls |
| R5 | Network breadcrumbs keep method, status and a **templated** path (`/turn/:id`) only | Sentry `beforeBreadcrumb` |
| R6 | Lock-screen notification text is content-free by default | `LocalNotifier` contract; spec SG-NOTIFY |
| R7 | Telemetry sinks are registered only after consent; turning consent off removes them at once | composition root; unit test |
| R8 | The relay stores no content: only key hashes, counters, buckets and daily totals | relay spec; code review trigger |
| R9 | Native crash events carry no `user`, no installation id and no unscrubbed `exception.value`/`message` | native Sentry options; envelope-capture test |

Sentry configuration (second line of defence, `@sentry/react-native@8.38.0`). **The JS `beforeSend` "only filters events generated from the JavaScript layer. Native events (from Android, iOS, or other native code) are not filtered"** [V https://docs.sentry.io/platforms/react-native/configuration/filtering/], and the SDK's default user is an installation id (as reported by the review; re-check at M0). So scrubbing is configured in both layers:

```ts
Sentry.init({
  dsn, sendDefaultPii: false,
  attachScreenshot: false, attachViewHierarchy: false, enableLogs: false,   // no replay integration, ever
  beforeBreadcrumb: (b) => {
    if (b.category === 'console') return null;
    if (b.category === 'fetch' || b.category === 'xhr') {
      const d = b.data ?? {};
      return { ...b, data: { method: d['method'], status_code: d['status_code'], url: templatePath(d['url']) } };
    }
    return ALLOWED_CATEGORIES.has(b.category ?? '') ? b : null;   // = keys of LogEvents + navigation
  },
  beforeSend: (e) => { delete e.request; delete e.extra; delete e.user; return scrubStrings(e); },
});
// Native layers (O-owned config plugin / native init): Android SentryOptions.BeforeSendCallback and Cocoa options.beforeSend
// drop `user` and scrub exception.value / message; iOS enableMemoryIntrospection:false explicit. Exact Expo plugin keys UNVERIFIED at M0.
```

- **Test (replaces "Sentry init has no user id"):** `sentry-envelope.e2e` points the DSN at a local mock, forces a JS crash and a native crash, and asserts there is no `user.id`, no installation id and no canary string in any envelope.
- **Fallback:** if native scrubbing can't be guaranteed, declare Crash Data on the App Privacy label as Collected, Not Linked (privacy spec §10.1).

The Sentry free plan figures (5k errors/month, 1 user) are UNVERIFIED on sentry.io. Because `LogSink` is a port, moving to "ring buffer only" or self-hosted GlitchTip is a one-file change.

---

## 9. Module encapsulation (three layers, all enforced)

**Layer 1: `exports` maps (compiler).** Every workspace package exposes only its entry points. Deep imports fail to resolve under `moduleResolution: bundler`.

```jsonc
// packages/core/package.json
{ "name": "@slowglass/core", "type": "module", "sideEffects": false,
  "exports": { ".": "./src/index.ts", "./testing": "./src/testing/index.ts" } }
```

**Layer 2: `eslint-plugin-boundaries@7.4.5` inside `apps/mobile`.** v7 folds `element-types`, `entry-point` and `no-private` into `boundaries/dependencies` with `policies`. Entry points are restricted with `fileInternalPath`. Syntax checked against the plugin docs via Context7 ([dependencies rule](https://github.com/javierbrea/eslint-plugin-boundaries/blob/master/packages/website/docs/rules/dependencies.md), [entry-point migration](https://github.com/javierbrea/eslint-plugin-boundaries/blob/master/packages/website/docs/rules/entry-point.mdx)).

```js
// tooling/eslint/boundaries.mjs
import boundaries from 'eslint-plugin-boundaries';
export const boundariesConfig = {
  plugins: { boundaries },
  settings: {
    'boundaries/elements': [
      { type: 'route',       pattern: 'apps/mobile/app/**',             mode: 'full' },
      { type: 'feature',     pattern: 'apps/mobile/src/features/*',     capture: ['feature'] },
      { type: 'shared',      pattern: 'apps/mobile/src/shared/*',       capture: ['lib'] },
      { type: 'platform',    pattern: 'apps/mobile/src/platform/*',     capture: ['capability'] },
      { type: 'composition', pattern: 'apps/mobile/src/composition/**', mode: 'full' },
    ],
    'boundaries/files': [{ pattern: '**/*.test.{ts,tsx}', category: 'test' }],
  },
  rules: {
    'boundaries/dependencies': ['error', {
      default: 'disallow',
      policies: [
        { from: { element: { type: '*' } }, allow: { to: { element: { type: 'shared' } } } },
        { from: { element: { type: 'route' } },
          allow: { to: { element: { type: 'feature', fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'feature' } },        // other features: public API only
          allow: { to: { element: { type: 'feature', fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'composition' } },
          allow: { to: { element: { type: ['feature', 'platform'] } } } },
        { from: { element: { type: '*' } }, disallow: { to: { file: { categories: 'test' } } } },
      ],
    }],
  },
};
```

UNVERIFIED at M0: how v7 treats imports *within* one element (a feature importing its own `ui/`). Test it on a two-feature fixture. As a belt-and-braces fallback, add `no-restricted-imports` with the pattern `**/features/*/{ui,model,data}/**` for imports that cross features.

**Layer 3: `dependency-cruiser@18.9.0` (workspace graph, CI and pre-push).**

```js
// .dependency-cruiser.cjs (excerpt)
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    { name: 'pure-packages-stay-pure', severity: 'error',
      from: { path: '^packages/(core|contracts|companion-brain|memory|backup-core|privacy)/src', pathNot: '\\.(test|bench)\\.tsx?$' },
      to: { dependencyTypes: ['npm'], pathNot: 'node_modules/(zod|fflate)/' } },   // fflate: backup compression (Hermes has no CompressionStream)
    { name: 'mobile-never-imports-relay', severity: 'error', from: { path: '^apps/mobile' }, to: { path: '^relay/' } }, // incl. relay/src/persona
    { name: 'testing-only-from-tests', severity: 'error',
      from: { pathNot: '(\\.(test|bench)\\.tsx?$|/testing/|/__tests__/)' }, to: { path: '^packages/core/src/testing/' } },
    // SDK rules below are GENERATED by scripts/gen-adapters.ts from each adapter.json; shown as generated today.
    { name: 'model-sdks-only-in-their-adapter', severity: 'error',                     // founder req 4, CI-enforced
      from: { pathNot: '^relay/src/adapters/llm/anthropic/' }, to: { path: 'node_modules/@anthropic-ai/' } },
    { name: 'openai-sdk-only-in-its-adapter', severity: 'error',
      from: { pathNot: '^relay/src/adapters/llm/openai-compat/' }, to: { path: 'node_modules/openai/' } },
    { name: 'on-device-ai-only-in-its-adapter', severity: 'error',
      from: { pathNot: '^apps/mobile/src/platform/(models/[^/]+|embedder)/' },
      to: { path: 'node_modules/(ai|@ai-sdk|@react-native-ai|llama\\.rn|react-native-executorch)/' } },
    { name: 'storage-natives-only-in-storage', severity: 'error',
      from: { pathNot: '^(packages/storage|apps/mobile/src/platform/(sqlite|secure-store))/' },
      to: { path: 'node_modules/(expo-sqlite|@op-engineering/op-sqlite|expo-secure-store)/' } },
    { name: 'adapters-do-not-import-adapters', severity: 'error',
      from: { path: '(relay/src/adapters/llm|apps/mobile/src/platform/models)/([^/]+)/' },
      to: { path: '(relay/src/adapters/llm|apps/mobile/src/platform/models)/', pathNot: '$1/$2/' } },
    { name: 'not-to-test', severity: 'error', from: { pathNot: '\\.(test|bench)\\.tsx?$' }, to: { path: '\\.(test|bench)\\.tsx?$' } },
    // Crisis independence (SPEC-023 §12, SPEC-025 §12). The crisis card lives in features/safety.
    // The Guard MAY import the crisis_output pattern set; the reverse direction is forbidden.
    { name: 'crisis-never-imports-guard', severity: 'error',
      from: { path: '^apps/mobile/src/features/safety/' }, to: { path: '^packages/companion-brain/src/guard/' } },
    { name: 'crisis-never-imports-net-or-chat-model', severity: 'error',
      from: { path: '^apps/mobile/src/features/safety/' },
      to: { path: '^apps/mobile/src/(platform/net|features/chat/model)/' } },
  ],
  options: { doNotFollow: { path: 'node_modules' }, tsConfig: { fileName: 'tsconfig.base.json' },
             enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'react-native', 'default'] } },
};
```

(The generated rule is per adapter folder, using each `adapter.json`'s `sdkPackages`; the regex above is the union shown for readability.)

### 9.1 The rest of the ESLint config

Base: `eslint-config-expo/flat` + `typescript-eslint` `strictTypeChecked` + Prettier, on ESLint 9.x (Expo lags ESLint 10).

```js
// eslint.config.mjs (root, O-owned) — additions to the harness base
const BOUNDARY_FILES = ['**/platform/**', 'relay/src/adapters/**', 'relay/src/index.ts', 'packages/storage/**',
  '**/composition/**', 'apps/mobile/app/**/_layout.tsx', 'packages/core/src/{result,validate}.ts'];
export default defineConfig([
  boundariesConfig,
  { files: ['**/*.{ts,tsx}'], plugins: { 'check-file': checkFile }, rules: {
      '@typescript-eslint/switch-exhaustiveness-check': ['error',
        { allowDefaultCaseForExhaustiveSwitch: true, considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true }],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-restricted-syntax': ['error', /* TryStatement, TSEnumDeclaration, JSON.parse — see §5 */],
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Network calls live in adapters (consent + attestation).' }],
      'check-file/filename-naming-convention': ['error', { 'src/**/*.{ts,tsx}': 'KEBAB_CASE' }, { ignoreMiddleExtensions: true }], // expo-router files under apps/mobile/app (_layout, [id], +not-found) are excluded
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 10], 'max-depth': ['error', 3], 'max-params': ['error', 3],
      'no-console': 'error', 'no-param-reassign': ['error', { props: true }],
  } },
  { files: ['**/*.tsx'], rules: { 'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }] } },
  { files: BOUNDARY_FILES, rules: { 'no-restricted-syntax': ['error', /* enum + JSON.parse selectors only */],
                                    'no-restricted-globals': 'off' } },
  { files: ['packages/{core,contracts,companion-brain,backup-core}/src/**/*.ts'], plugins: { functional }, rules: {
      'functional/no-throw-statements': 'error',
      'functional/immutable-data': ['error', { ignoreClasses: true, ignoreImmediateMutation: true }],
      'functional/no-let': ['error', { allowInForLoopInit: true }],
  } },
  { files: ['**/src/hot/**/*.ts'], rules: {                 // hot kernels mutate preallocated typed arrays by design
      'functional/immutable-data': 'off', 'functional/no-let': 'off', 'local/require-complexity-doc': 'error',
      'max-params': 'off',                                  // kernels take preallocated outputs (topK 6, scan 5, minhash64 5, composePose 4)
      // typed-array reads are `number | undefined` under noUncheckedIndexedAccess; loop guards prove the bound,
      // and a `?? 0` per element costs a branch in an interpreter. `!` is allowed here only.
      '@typescript-eslint/no-non-null-assertion': 'off' } },
  { files: ['packages/core/src/errors/**'], rules: { 'functional/no-throw-statements': 'off' } },
  { files: ['**/*.{test,bench}.{ts,tsx}', '**/testing/**'], rules: {
      'max-lines': 'off', 'max-lines-per-function': 'off', '@typescript-eslint/consistent-type-assertions': 'off',
      'no-restricted-syntax': 'off' } },
  // ConsentToken minting: only packages/privacy/src/consent.ts may construct the brand (lint exemption + grep test).
]);
```

The `**/testing/**` override relaxes assertions inside test helpers, so the dependency-cruiser rule `testing-only-from-tests` stops production code from importing them, and a CI test greps that the `ConsentToken` brand symbol is constructed only in `packages/privacy/src/consent.ts`. All §9 rules are validated on an M0 fixture (a two-feature app, a hot kernel, a router file, a storage adapter, a colocated test) before `eslint.config.mjs` is frozen.

`switch-exhaustiveness-check` option names come from the typescript-eslint docs via a search summary (UNVERIFIED primary read). `local/require-complexity-doc` is a ~40-line in-repo rule: every export under `src/hot/**` needs JSDoc `@complexity` and `@bounds` tags.

---

## 10. Dependency injection: composition root, no framework

Factories take a `deps` object and return an interface. One pure function builds the graph. No container library (they need decorators and `reflect-metadata`, and they hide the graph from agents).

```ts
// apps/mobile/src/composition/container.ts (O-owned)
export function createContainer(cfg: AppConfig, p: PlatformAdapters): AppDeps {
  const { clock, ids, random } = p.runtime;
  const logger = createLogger(cfg.log, p.sinks);              // sinks already filtered by consent
  const consent = createConsentLedger({ db: p.db, clock });
  const models = createModelRegistry(cfg.models, MODEL_FACTORIES, { logger, clock, random, relay: p.relay, consent });
  const memory = createMemoryRepository({ db: p.db, vectors: p.vectorIndex, fts: p.fts, clock, logger });
  return Object.freeze({
    logger, clock, consent,
    notebook: createNotebookService({ memory, clock, logger }),
    chat: createChatService({ models, memory, outbox: p.outbox, crisis: p.crisisScreen, logger, clock }),
    proactive: createProactiveService({ ledger: p.ledger, notifier: p.notifier, clock, logger }),
  });
}

// React: one context; screens never construct services.
const DepsContext = createContext<AppDeps | null>(null);
export function useDeps(): AppDeps {
  const d = useContext(DepsContext);
  invariant(d, 'DepsProvider missing');
  return d;
}
```

- Tests use `createTestContainer(overrides: Partial<AppDeps>)` with fakes from `@slowglass/core/testing` (seeded `Clock`, `Random`, `IdGen`, in-memory repositories, `FixtureProvider`).
- Relay handlers have the signature `handler(req, env, deps)`. `relay/src/index.ts` builds `deps` once per isolate.
- Lifetimes: app singletons are built once. Per-turn objects (AbortController, stream accumulator) are created inside services, never in the container.
- `LLM_MODE=fixture` selects `FixtureProvider`. A production build refuses to start if it is set.

---

## 11. State management (local-first)

| Kind of state | Tool | Rules |
|---|---|---|
| Durable domain state (notes, ledger, transcripts, outbox, consent, `domain_event`) | Encrypted SQLite behind repository ports | Writes go through `tx()`. It is the single source of truth |
| Reactive reads | `LiveQuery<T>` port + `useSyncExternalStore` | Invalidation per table, coalesced per microtask. `get()` returns a referentially stable snapshot |
| Ephemeral UI and session state (streaming buffer, composer draft, sheet state, slider preview) | Zustand 5.1, **one store per feature** in `features/<x>/model/` | Exposed only via hooks in `index.ts`. `persist` only for small preferences, with a versioned zod migration. **Never** transcript or health text |
| Network state (relay calls, entitlements, attestation) | TanStack Query 5.108, `networkMode: 'offlineFirst'` | Its persister never persists content-bearing queries |

```ts
// packages/core/src/ports/live-query.ts
export interface LiveQuery<T> { get(): T; subscribe(onChange: () => void): () => void }
// apps/mobile/src/shared/lib/use-live.ts
export function useLive<T>(q: LiveQuery<T>): T { return useSyncExternalStore(q.subscribe, q.get, q.get); }
```

Avoid for now: Legend State (v3 still beta), TanStack DB (1.0 RC). Drizzle `useLiveQuery` re-runs only on the query's main table, which is why the `LiveQuery` port owns invalidation.

**Extension point for the gamification spec (not designed here).** An append-only `domain_event(id UUIDv7, type, schema_version, occurred_at, payload)` table, with `payload` a zod discriminated union in `contracts`, plus an `ext_state` table. Gamification becomes a *projection*: a pure function over events plus a materialized table. No decay columns and no new columns on existing tables.

---

## 12. Async, cancellation and concurrency

- Every long operation takes an `AbortSignal`. Screens abort on unmount; a new turn aborts the previous one (`superseded`).
- **Single-flight** for reconcile jobs (notifications, re-embed, backup): one run at a time. A request that arrives during a run sets a "dirty" flag and triggers one re-run.
- No `setTimeout` in domain code. Inject `Clock` and a `Scheduler` so tests are deterministic.
- SQLite writes are serialized by the driver. Long jobs (re-embed, backup, retention sweep) work in **batches of ≤ 500 rows per transaction**, so UI writes never wait long.
- Background tasks (`expo-background-task`) are opportunistic: correctness never depends on them running.

---

## 13. Naming and files

| Thing | Convention | Example |
|---|---|---|
| Files and folders | kebab-case; middle extensions allowed | `rank-memory.ts`, `rank-memory.test.ts`, `rank-memory.bench.ts` |
| Types, interfaces, components | PascalCase; no `I` prefix | `ModelProvider`, `FieldNote` |
| Functions | verbs, camelCase; factories `createX`; hooks `useX` | `loadNote`, `createChatService` |
| Booleans | `is/has/should/can/did/will` prefix | `isPressed` |
| Branded IDs | `XxxId` | `TurnId` |
| Error codes | PascalCase string literals | `'ContextOverflow'` |
| Log events | `domain.noun.verb` | `chat.turn.start` |
| Requirement IDs | `SG-<AREA>-NNN` | `SG-MEM-002` |
| Ports | plain nouns; `XxxPort` only on a name clash | `Clock`, `Embedder` |
| Barrels | only a package's or feature's `index.ts`; no nested barrels | — |

Size limits (lint): 300 lines per file, 60 per function (80 in `.tsx`), complexity 10, depth 3, at most 3 parameters (use an options object). Small files suit agent-driven edits.

---

## 14. Privacy by construction

Every field in a spec carries a data class:

| Class | Meaning | Allowed destinations |
|---|---|---|
| P0 | Public or static (app version, route IDs, error codes) | anywhere, including logs |
| P1 | Pseudonymous device data (install HMAC, counters, durations) | relay counters, consent-gated telemetry |
| P2 | Personal or health content (messages, notes, doses, check-ins, photos, names) | the encrypted DB; a consented model provider **for one request**; the user's own encrypted backup or export. Never logs, telemetry, notification text or the widget |

Consent is a type, not a convention. **The canonical types are the privacy spec §6.1** (`Purpose`, `ConsentKey`, `ConsentToken = {[brand], key, noticeVersion}`) and its `consent_event` DDL (§6.2, `at` INTEGER epoch ms), frozen by O in `packages/contracts/src/privacy`. This section does not restate them.

```ts
// packages/privacy/src/consent.ts — the only module that constructs the ConsentToken brand
import type { ConsentToken, Purpose } from '@slowglass/contracts/privacy';
export interface ConsentLedger {
  /** O(1): Map lookup keyed `${purpose}:${recipientId}`; compares the stored noticeVersion. */
  require(purpose: Purpose, recipient: DataRecipient | null): Result<ConsentToken, ConsentError>;
}
// The relay model provider cannot be called without one per recipient in the request.
export interface RelayTransport {
  turn(req: ModelRequest, consent: readonly ConsentToken[], signal: AbortSignal): AsyncIterable<ModelEvent>;
}
```

- The `as` ban plus the `testing-only-from-tests` rule and a grep test mean only `packages/privacy/src/consent.ts` can mint a `ConsentToken`.
- Fallback chains are filtered **at config load** to recipients the user has already consented to. A cross-vendor hop without consent is skipped, never prompted mid-conversation.
- On-device providers have `recipient: null` and need no AI consent.
- Declining cloud AI leaves a working app in **Letters mode** (authored lines plus the letter-later outbox; there is no on-device generative Hollis in v1, 06 §0.5). Rituals, logs, crisis help, report, export and erase never depend on cloud consent.

---

## 15. Performance rules

- Hot-path code lives in `src/hot/**` of its package. Each export has JSDoc `@complexity time O(…) space O(…)` and `@bounds n ≤ …` tags, plus an entry in [ALGORITHMS.md](./ALGORITHMS.md).
- Inside hot loops: no allocation (preallocate typed arrays), no closures, no `Array.prototype.sort` over more than the bounded candidate set, no regex alternation over the lexicon, and no zod parsing (parse at the boundary, not per element).
- Plan for **Hermes as an interpreter.** Whether Hermes V1 has a JIT is not confirmed; assume interpreter speed, roughly 5–20× slower than V8 for tight loops (UNVERIFIED). CI benches run on V8, so they are **relative** checks only; absolute budgets come from the on-device bench screen on RefDevice-A.
- Memory budget: foreground PSS ≤ 300 MB, JS heap ≤ 120 MB, resident algorithm structures ≤ 15 MB in total. The embedder model loads only while needed and is released after 60 s idle.

---

## 16. Testing expectations

| Layer | Tool | Bar |
|---|---|---|
| Static | `tsc`, ESLint, Prettier, Knip, depcruise, `spec-lint` | 0 errors |
| Copy lint (SPEC-025 SG-ERR-002/003, P10) | `scripts/copy-lint.ts` over the `errors`, `status`, `paywall` and `lines` namespaces | 0 hits: a word-boundary regex over the banned list (§6.7.4, including the 07 lexicon); en-US title ≤ 40 chars, flavour ≤ 60, body ≤ 160 (≤ 280 on sheets and screens); ≤ 20 words per sentence; no `{n}` numeral placeholder in titles. No readability-grade score (too noisy on 1–3 sentence strings); tone is human-reviewed |
| Build config (SPEC-025 SG-NET-041) | CI check over `eas.json` / build profiles | Fails any build profile that sets `EXPO_PUBLIC_USE_RN_FETCH` (the SSE path is built and tested on `expo/fetch`, 06 §11.5 spike 1) |
| Pure packages | Vitest 5 + `@fast-check/vitest` | ≥ 90% lines; every SPEC property has a `test.prop`; every hot path has a differential or model-based property |
| Benches | Vitest 5 `*.bench.ts` (relative); Reassure (render counts); on-device bench screen (absolute) | No regression > 15% against the stored baseline (asserted on the self-hosted runner; report-only on `ubuntu-slim`); device p95 within budget |
| App | Jest + `jest-expo` + RNTL + MSW (fixtures built from contracts) | ≥ 70% lines, ≥ 60% branches; every screen has a render, main-interaction and `toBeAccessible` test |
| Relay | Vitest in the Workers runtime (pool package to confirm at M0, UNVERIFIED) | Every route; every taxonomy mapping; 429/529/abort/mid-stream error; CPU per turn recorded |
| Conformance kits | `@slowglass/core/testing` | Every adapter of every port passes the shared kit with recorded fixtures (no network) |
| Storage on device | dev-build integration suite plus Maestro | Cipher check, wrong key, migrations from every shipped schema fixture, forget-is-physical canary |
| Evals | promptfoo + `evals/gate.ts` | Safety 100% (pass^3), crisis recall ≥ 0.98, memory ≥ 90%, persona ≥ 90%, anti-repetition ≥ 95% |
| E2E | Maestro (Android emulator locally; iOS via the free route chosen in M0) | Smoke 100% green; ≤ 2% flake |
| Privacy | canary E2E; deletion-coverage test; log-catalog type guard | 0 canary hits anywhere |

Test-writing rules:
- Test names cite requirement IDs: `test('SG-MEM-002 tombstoned facts are never returned', …)`. `spec-trace` relies on this.
- Prefer fakes from `core/testing` over mocks. Mock only native modules at the Jest boundary.
- Seed every random source (`Random` port, fast-check `seed` printed on failure).
- fast-check `Command` classes: write explicit fields, because `erasableSyntaxOnly` rejects constructor parameter properties (`constructor(readonly v: number)` as in the fast-check docs).
- Vitest 5 changed benchmarks: `bench` is a test-context fixture inside files matching `*.bench.ts`, run with `vitest bench`. `--compare` and `--outputJson` are gone; baselines use `writeResult` and `bench.from()` ([Vitest migration guide](https://github.com/vitest-dev/vitest/blob/main/docs/guide/migration/index.md), via Context7).

```ts
// packages/core/src/hot/top-k.bench.ts
import { test, expect } from 'vitest';
import { topK } from './top-k';
import { seededCandidates } from '../testing/fixtures';

test('BENCH-MEM-TOPK m=150 k=8', async ({ bench }) => {
  const { scores, ids } = seededCandidates(150, 42);
  const outScores = new Float64Array(8), outIds = new Int32Array(8);
  const result = await bench.compare(
    bench.from('baseline', './__bench__/top-k.baseline.json'),
    bench('current', { writeResult: './__bench__/top-k.current.json', warmupIterations: 50 },
      () => { topK(scores, ids, 150, 8, outScores, outIds); }),
  );
  if (process.env['BENCH_GATE'] === '1') {   // set only on the self-hosted Windows runner
    const ratio = result.get('current')!.mean / result.get('baseline')!.mean;   // field names UNVERIFIED (open item 6)
    expect(ratio).toBeLessThan(1.15);
  }
});
```

Benches gate only on the pinned self-hosted runner; on `ubuntu-slim` they run report-only, because shared-runner variance often exceeds 15%.

---

## 17. Pull request checklist

Copy into `.github/pull_request_template.md` (O-owned).

```markdown
### Spec
- [ ] Spec: `docs/specs/NNN-slug.md` (status: accepted | implementing) — or mini-spec below
- [ ] Requirement IDs covered: SG-…   Properties: P…   Benches: BENCH-…
- [ ] Spec unchanged, or a `spec(NNN):` amendment PR is linked

### Correctness
- [ ] Expected failures return `Result`; no new `try/catch` outside boundary files
- [ ] New error codes added to the taxonomy *and* to the policy tables; switches are exhaustive
- [ ] Every new trust boundary parses with `parseAt`
- [ ] Tests written first (red → green); names cite requirement IDs

### Modularity
- [ ] Only owned paths touched (workstream ownership); frozen interfaces changed only through O
- [ ] No vendor SDK outside its adapter folder; depcruise and boundaries lint green
- [ ] New adapter? It passes the conformance kit, has a config entry, an eval-lock entry and a DataRecipient

### Privacy and safety
- [ ] Data class (P0/P1/P2) stated for every new field; no P2 in logs, telemetry, notifications, widget or URLs
- [ ] New off-device data flow? Consent purpose and privacy-policy row updated
- [ ] Crisis path unaffected, or the crisis Maestro flow re-run
- [ ] No limiter or error path can cut a reply mid-stream

### Performance
- [ ] Hot-path changes carry `@complexity`/`@bounds`; bench within 15% of baseline; ALGORITHMS.md updated

### Ship
- [ ] `pnpm verify` green locally; CI green (including the copy lint and the `EXPO_PUBLIC_USE_RN_FETCH` check)
- [ ] New or changed user-facing copy is in the error-copy catalogue and passes the copy lint
- [ ] Prompt, model or route change → eval smoke green, cost delta noted, eval-lock updated
- [ ] Human review requested if: prompts/safety, migrations, paywall copy, native deps, assets, rate limits
- [ ] Risky behaviour behind a kill switch (signed static JSON from our Worker)
```

---

## 18. Definition of done

See [SPEC-PROCESS.md §9](./SPEC-PROCESS.md#9-definition-of-done). It replaces PLAN's DoD items about RLS, pgTAP and Deno, which no longer apply under local-first with no server database.

---

## 19. Decisions where the research disagreed

| # | Topic | Options in research | Decision | Why |
|---|---|---|---|---|
| D1 | Error shape | `ModelError` with `retryable/fallbackable` flags (model-agnostic) vs `kind/code` union (eng-standards) vs per-port codes (storage, on-device) | One `kind/code` union; flags derived from a `satisfies Record<ProviderCode, …>` table | One place to change policy; codes stay serializable; exhaustive |
| D2 | Refusal | error code (eng-standards) vs finish reason (model-agnostic) | Finish reason | A refusal is a successful response; escalation is a routing decision |
| D3 | Retry layering | SDK `maxRetries` 1–2 (model-agnostic) vs 0 (relay-scale, spec-dsa) | `maxRetries: 0`; one `RetryPolicy` in core | Identical behaviour for every adapter; retries limited to before the first byte; no stacked loops |
| D4 | Adapter folders | `packages/model-adapters` vs `relay/src/adapters/llm` | `relay/src/adapters/llm/<id>` (hosted), `apps/mobile/src/platform/models/<id>` (device), `packages/storage` (storage) | Adapters live with their runtime; depcruise rules are generated per folder from `adapter.json` |
| D6 | Mid-stream failure copy | `errors.provider.restarting` vs continuation | Continuation copy from the error-copy catalogue (SPEC-025 §6.7.7): `StreamDropped` → CHAT-02, then CHAT-03 when exhausted or expired; shown text is never wiped (06 §5.5) | "Hollis finishes his thought" |
| D5 | Spec location | `features/<x>/<x>.spec.md` vs `specs/NNN-slug/` | `docs/specs/NNN-slug.md` (single file; folder only when large) | One discoverable place across workstreams; owner in front matter |

## Open items for M0 (UNVERIFIED)

1. `expo/tsconfig.base` (SDK 58) with `verbatimModuleSyntax`, `erasableSyntaxOnly` and `noPropertyAccessFromIndexSignature`.
2. eslint-plugin-boundaries v7 intra-element semantics, on a two-feature fixture.
3. Hermes in an SDK 58 release build: `AbortSignal.any/timeout`, `Error.cause`, `new Function`, `DOMException`. Mostly resolved by SPEC-025: RN 0.88 `AbortSignal.timeout/any` are source-verified, and `isAbort` checks `signal.aborted` first, so it doesn't depend on `DOMException`. It still needs a check in a release build on a device (SPEC-025 iOS checklist DC-8).
4. Sentry: free-plan limits; that the global handler is installed by default.
5. zod 4.6: `z.uuid({ version })` and `z.int()` signatures.
6. Vitest 5 bench result fields (for an absolute assertion inside a bench test). Until then, benches compare against stored baselines only.
7. Relay test runner in the Workers runtime under Vitest 5.

## Sources

- npm registry (versions, dates, peers), queried 2026-12-06 in the research docs listed at the top.
- TypeScript 6.0: https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html
- typescript-eslint `switch-exhaustiveness-check`: https://typescript-eslint.io/rules/switch-exhaustiveness-check/
- zod: https://zod.dev/api · https://zod.dev/json-schema · https://zod.dev/compile
- eslint-plugin-boundaries (Context7): https://github.com/javierbrea/eslint-plugin-boundaries
- dependency-cruiser: https://github.com/sverweij/dependency-cruiser
- eslint-plugin-functional: https://github.com/eslint-functional/eslint-plugin-functional
- Expo Router error handling: https://docs.expo.dev/router/error-handling/
- Sentry React Native: https://docs.sentry.io/platforms/react-native/configuration/options/
- fast-check (Context7): https://github.com/dubzzz/fast-check/blob/main/website/docs/advanced/model-based-testing.md · https://github.com/dubzzz/fast-check/blob/main/packages/vitest/README.md
- Vitest 5 benchmarking (Context7): https://github.com/vitest-dev/vitest/blob/main/docs/guide/benchmarking.md
- Zustand 5.1: https://github.com/pmndrs/zustand/releases/tag/v5.1.0 · expo-sqlite: https://docs.expo.dev/versions/latest/sdk/sqlite/
