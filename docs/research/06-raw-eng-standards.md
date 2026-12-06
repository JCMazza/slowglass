# 06 (raw) Engineering standards: TypeScript and React Native for a large, modular, local-first app

Checked on 2026-12-06. Workstream: eng-standards. This document feeds the orchestrator's M0 root configs (`tsconfig.base.json`, `eslint.config.mjs`, `.dependency-cruiser.cjs`) and `packages/core` (Result, errors, logger port). Those files are frozen interfaces owned by O, so everything below is a **proposal**.

**How this was checked.** Package versions, release dates, peer ranges and weekly downloads come straight from the npm registry API (`registry.npmjs.org`, `api.npmjs.org`), queried today. Library behaviour comes from Context7 (vendor docs) and WebSearch. WebFetch was unavailable in this session because its backing model errored, so some claims rest on search summaries of official pages; those are marked. **UNVERIFIED** marks anything not confirmed against a primary source.

It applies founder requirements 1–6, which override `docs/PLAN.md` where they conflict. The relevant ones are local-first, model-agnostic, free-first and engineering quality. It also applies the latest user note, "so we should be an easy adapter". §7 therefore makes the ModelProvider port and its error mapping the reference example of the patterns here.

---

## 0. Decisions at a glance

| Topic | Recommendation | Main reason |
|---|---|---|
| Result type | **Hand-rolled** `Result<T,E>` in `packages/core/src/result.ts` (~80 lines, zero deps). House style is early return. Fallback library: `better-result@3.0.1`. | neverthrow has had no release since 8.2.0 (2025-02-21) and is rated inactive. Effect 4 brings a whole new paradigm, plus Hermes workarounds. better-result is ESM-only, and jest-expo already has ESM friction. |
| Error model | Plain readonly objects in a closed union on `kind` (`domain` / `validation` / `infra` / `provider` / `safety` / `cancelled`), each with a `code` union. Bugs (`Defect`) are **thrown**, never returned. | Serializable, cheap, checked exhaustively, safe to log. |
| Exhaustiveness | `assertNever` plus `@typescript-eslint/switch-exhaustiveness-check` with `considerDefaultExhaustiveForUnions: false`, `requireDefaultForNonUnion: true` | Adding a union member breaks the build at every switch over it. |
| Branded types | zod `.brand<"X">()` in `packages/contracts`, the only way to construct them | Values are nominal and validated at the same time. |
| Validation | zod 4.6.7 at **every** trust boundary (list in §4). `.exactOptional()` / `.exactPartial()` to match `exactOptionalPropertyTypes`. `z.config({ jitless: true })` set explicitly. | Contracts double as specs and JSON Schema. Hermes and Workers can't use the JIT anyway. |
| tsconfig | TS 6.x (Expo pins it), `strict` plus `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `isolatedModules` | TS 7 has no compiler API yet and typescript-eslint's peer range is `<6.1.0`. |
| try/catch | Allowed only in boundary files (adapters, platform, composition, route boundaries, Worker entrypoints). Enforced with `no-restricted-syntax` on `TryStatement` plus `functional/no-throw-statements` in pure packages. | Expected failures are values; only boundaries convert exceptions. |
| React error boundaries | Expo Router `export function ErrorBoundary` per route group, plus `react-error-boundary@6.1.6` around risky widgets (the Skia/Reanimated character, the message renderer). The crisis entry point sits **outside** every boundary. | Event handlers and async code are handled by Results, not boundaries. |
| Logging | Hand-rolled `Logger` port with a **typed event catalog**. Attributes can only be numbers, booleans, branded IDs or enum literals; there is no free-text `string`. Sinks: dev console, an in-memory ring buffer, and Sentry breadcrumbs (consent-gated). Sentry scrubbers stay on as defence in depth. | Privacy by construction beats regex redaction. The sink is swappable, which matters for free-first. |
| Encapsulation | Three layers: (1) every package has a `package.json` `exports` map; (2) `eslint-plugin-boundaries@7.4.5` with the `boundaries/dependencies` rule inside the app; (3) `dependency-cruiser@18.9.0` for workspace-level rules and `no-circular` in CI. | The compiler, the linter and the CI graph each catch different leaks. |
| DI | A composition root made of plain factory functions; deps reach React through one Context. No container library. | No decorators or `reflect-metadata`, which `erasableSyntaxOnly` forbids anyway. |
| State | Encrypted SQLite is the source of truth behind repository ports, with a small `LiveQuery` port read through `useSyncExternalStore`. Zustand 5.1 for ephemeral UI and session state. TanStack Query 5.108 for **network** calls only. Avoid Legend State (v3 still beta) and TanStack DB (1.0 RC) for now. | Local-first without betting on pre-1.0 sync engines. |
| Size and complexity | `max-lines` 300, `max-lines-per-function` 60 (80 in `.tsx`), `complexity` 10, `max-depth` 3, `max-params` 3 | Small files suit agent-driven editing. |
| Hot paths | Each has a stated time/space bound and a data structure (§13). | Founder requirement 6. |

---

## 1. Result types: neverthrow vs hand-rolled vs Effect (and others)

### Evidence

| Library | Latest (npm, today) | Last release | Weekly downloads | Notes |
|---|---|---|---|---|
| `neverthrow` | 8.2.0 | **2025-02-21** | 4.46M | Snyk rates it "Inactive"; Aikido reports no releases in 12 months and a single maintainer. ([Snyk](https://security.snyk.io/package/npm/neverthrow), [Aikido](https://intel.aikido.dev/packages/npm/neverthrow)) The companion `eslint-plugin-neverthrow` is also inactive. |
| `effect` | 4.2.1 | 2026-12-06 | 61.6M | 4.0 shipped 2026-09-30 with a rewritten runtime and LTS to Sep 2029. Its own figure for a minimal bundle is about 7 kB (unverified independently), but barrel imports reportedly blow up to about 104 KB gzipped. ([InfoQ](https://www.infoq.com/news/2026/11/effect-4-0-release/)) On RN 0.88 / Hermes, community research lists the workarounds needed (an `import.meta` Babel plugin, a `crypto.getRandomValues` polyfill) and estimates about 0.8 MB minified. No official Hermes support statement. **UNVERIFIED.** ([delmir#17](https://github.com/the-dr-lazy/delmir/issues/17)) |
| `better-result` | 3.0.1 | 2026-08-11 | 12.3M | `Result.gen` generator composition, `TaggedError`, `Result.tryPromise` with retry. Zero deps, **ESM-only**, TS ≥5.4. ([GitHub](https://github.com/dmmulroy/better-result), [docs](https://better-result.dev/)) |
| `true-myth` | 9.4.0 | 2026-05-25 | 1.12M | Mature, class-based API. |
| `@praha/byethrow` | 0.13.0 | 2026-10-27 | n/a | Still pre-1.0. |
| `ts-results-es` | 7.1.0 | 2026-07-01 | 50K | Small user base. |

### Analysis
- **neverthrow:** a good API, but nobody maintains it. Adopting an abandoned dependency for the most-imported module in the codebase is the wrong risk, even though the code is small and stable.
- **Effect 4:** the strongest choice technically, with typed errors, DI (Layers), retries and schedules, interruption and Schema. But it is a paradigm, not a library. Every agent session would need Effect fluency, and Effect code makes up a large share of the codebase's idioms. Hermes needs workarounds, and bundle discipline (subpath imports only) is easy to get wrong. It is worth reconsidering for the **Cloudflare Worker relay only** (no Hermes, cold-start sensitive but small), and only after an ADR.
- **better-result:** the best-maintained lightweight library, and it ships agent skills. The objection is ESM-only, given the harness's known Jest/ESM friction ([04-test-harness.md](./04-test-harness.md) §4 "ESM friction"). It is the fallback if the hand-rolled version starts growing features.
- **Hand-rolled:** about 80 lines covers 95% of use. A discriminated union has no runtime cost and is trivially serializable across the SSE, Worker and native bridges. Agents write `if (!r.ok) return r;` reliably.

### Recommendation: `packages/core/src/result.ts`

```ts
// packages/core/src/result.ts. The only Result implementation in the repo.
export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E> = { readonly ok: false; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;
export type AsyncResult<T, E> = Promise<Result<T, E>>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });
export const OK_VOID: Ok<void> = Object.freeze({ ok: true, value: undefined });

export const map = <T, U, E>(r: Result<T, E>, f: (t: T) => U): Result<U, E> =>
  r.ok ? ok(f(r.value)) : r;
export const mapErr = <T, E, F>(r: Result<T, E>, f: (e: E) => F): Result<T, F> =>
  r.ok ? r : err(f(r.error));
export const andThen = <T, U, E, F>(r: Result<T, E>, f: (t: T) => Result<U, F>): Result<U, E | F> =>
  r.ok ? f(r.value) : r;
export const unwrapOr = <T, E>(r: Result<T, E>, fallback: T): T => (r.ok ? r.value : fallback);

/** Boundary helper: the only sanctioned way to turn a rejecting promise into a Result. */
export async function fromPromise<T, E>(
  run: () => PromiseLike<T>,
  onReject: (cause: unknown) => E,
): AsyncResult<T, E> {
  // eslint-disable-next-line no-restricted-syntax -- sanctioned boundary
  try { return ok(await run()); } catch (cause) { return err(onReject(cause)); }
}

/** Boundary helper for synchronous throwers (JSON.parse, native module calls). */
export function fromThrowable<T, E>(run: () => T, onThrow: (cause: unknown) => E): Result<T, E> {
  // eslint-disable-next-line no-restricted-syntax -- sanctioned boundary
  try { return ok(run()); } catch (cause) { return err(onThrow(cause)); }
}

/** Collect: first Err wins. O(n) time, O(n) space. */
export function all<T, E>(rs: readonly Result<T, E>[]): Result<T[], E> {
  const out: T[] = [];
  for (const r of rs) { if (!r.ok) return r; out.push(r.value); }
  return ok(out);
}
```

House rules:
1. Any function that can fail in an **expected** way returns `Result` / `AsyncResult`. The error type is a union of **specific codes**, never `AppError` as a whole, unless the function sits at a boundary.
2. Compose with early return (`if (!r.ok) return r;`). Use `map`/`andThen` only in short pipelines. No generator DSL.
3. `@typescript-eslint/no-floating-promises` and `no-misused-promises` are errors. An `AsyncResult` that is never awaited is a lint error, so a dropped error is impossible.
4. Never put `Result` in React state. Unwrap it in the hook and expose `{ status, data, error }` view-models.

---

## 2. Error taxonomy

Design: **plain readonly objects**, not `Error` subclasses. They serialize cleanly over SSE, the Worker and native bridges, need no `instanceof` across realms, and can be safely logged (the logger only takes `kind` + `code` + IDs). Each error has a top-level `kind` and a second-level `code`, both closed string-literal unions. The original exception goes in `cause` for **local debugging only**. The logger never serializes `cause` (§6).

```ts
// packages/core/src/errors.ts
import type { ProviderId, TurnId } from '@slowglass/contracts';

export type DomainCode =
  | 'NoteNotFound' | 'NoteTombstoned' | 'NoteImmutable'          // Field Notes
  | 'ShotLogConflict' | 'ScheduleInvalid'                         // rituals
  | 'FairUseSoftLimit' | 'FeatureLocked'                          // billing: soft, never mid-thought
  | 'PersonaVersionPinned' | 'BackupVersionUnsupported';
export type ValidationCode = 'SchemaMismatch' | 'OutOfRange' | 'Malformed';
export type InfraCode =
  | 'NetworkUnavailable' | 'Timeout' | 'HttpStatus'
  | 'StorageFull' | 'DbCorrupt' | 'DbLocked' | 'KeyUnavailable'  // SQLCipher key / SecureStore
  | 'AttestationFailed' | 'PermissionDenied' | 'NativeModuleMissing';
export type ProviderCode =                                        // normalized across every LLM/VLM adapter
  | 'RateLimited' | 'Overloaded' | 'ContextTooLong' | 'Refusal'
  | 'ContentFiltered' | 'AuthFailed' | 'BadRequest' | 'Unavailable'
  | 'CapabilityMissing' | 'MalformedOutput' | 'ToolArgsInvalid';
export type SafetyCode = 'CrisisDetected' | 'PolicyBlocked' | 'InjectionSuspected' | 'ErrandTierDenied';
export type CancelReason = 'user' | 'unmount' | 'superseded' | 'timeout' | 'background';

export type DomainError     = Readonly<{ kind: 'domain'; code: DomainCode; cause?: unknown }>;
export type ValidationError = Readonly<{ kind: 'validation'; code: ValidationCode; boundary: Boundary;
                                         paths: readonly string[]; cause?: unknown }>; // paths only, never values
export type InfraError      = Readonly<{ kind: 'infra'; code: InfraCode; status?: number; cause?: unknown }>;
export type ProviderError   = Readonly<{ kind: 'provider'; code: ProviderCode; providerId: ProviderId;
                                         retryAfterMs?: number; cause?: unknown }>;
export type SafetyError     = Readonly<{ kind: 'safety'; code: SafetyCode; turnId?: TurnId }>;
export type CancelledError  = Readonly<{ kind: 'cancelled'; reason: CancelReason }>;

export type AppError = DomainError | ValidationError | InfraError | ProviderError | SafetyError | CancelledError;
export type Boundary = 'http' | 'sse' | 'db' | 'kv' | 'secure-store' | 'route-params' | 'push'
                     | 'backup-import' | 'model-output' | 'tool-args' | 'native' | 'env' | 'worker-request';

/** A bug or broken invariant. Thrown, never returned; caught by error boundaries and global handlers. */
export class Defect extends Error { override readonly name = 'Defect'; }
export function invariant(cond: unknown, msg: string): asserts cond { if (!cond) throw new Defect(msg); }
export function assertNever(x: never): never { throw new Defect(`Unhandled variant: ${JSON.stringify(x)}`); }
```

Derived policies are **exhaustive functions** in one place, never ad hoc `if`s:

```ts
export function isRetryable(e: AppError): boolean {
  switch (e.kind) {
    case 'infra':    return e.code === 'NetworkUnavailable' || e.code === 'Timeout' || e.code === 'DbLocked'
                         || (e.code === 'HttpStatus' && (e.status === 429 || (e.status ?? 0) >= 500));
    case 'provider': return e.code === 'RateLimited' || e.code === 'Overloaded' || e.code === 'Unavailable';
    case 'domain': case 'validation': case 'safety': case 'cancelled': return false;
    default: return assertNever(e);
  }
}
/** Maps to an i18n key in Hollis's voice. Raw messages never reach UI. */
export function userMessageKey(e: AppError): `errors.${string}` { /* exhaustive switch */ }
```

Rules:
- **Safety is mostly an event, not an error.** The SSE `safety` event and the crisis card are normal control flow. `SafetyError` exists only for an operation that is *refused*, such as an errand tier denial.
- **Cancellation is not a failure.** UI and telemetry ignore `kind: 'cancelled'`, and it must never trip a circuit breaker or a retry. Normalize aborts in one helper. Don't rely on `DOMException`, `signal.reason` or `throwIfAborted()`: GitHub reports say Hermes lacks `DOMException` and RN's AbortSignal polyfill lacks `throwIfAborted`/`reason`, while Expo patches in `AbortSignal.timeout`/`any`. **UNVERIFIED** against official docs ([vercel/eve#3719](https://github.com/vercel/eve/issues/3719)). Feature-detect, and ship `core/abort.ts` with `anySignal()` / `timeoutSignal()` fallbacks.
- `ProviderError` is the **normalization contract for model adapters** (§7). Every adapter maps its SDK's errors (Anthropic 429/529, other hosts' errors, on-device "model not available") into these codes. The router, retry, fallback and circuit breaker then never see provider-specific shapes. That is what keeps a new adapter easy to add.

---

## 3. Exhaustive switches and branded types

**Exhaustiveness.** typescript-eslint's `switch-exhaustiveness-check` options and defaults are `allowDefaultCaseForExhaustiveSwitch: true`, `considerDefaultExhaustiveForUnions: false`, `requireDefaultForNonUnion: false`, and `defaultCaseCommentPattern` (built-in `/^no default$/iu`) ([typescript-eslint docs](https://typescript-eslint.io/rules/switch-exhaustiveness-check/), [rule source](https://github.com/typescript-eslint/typescript-eslint/blob/main/packages/eslint-plugin/src/rules/switch-exhaustiveness-check.ts); checked via search summary). Recommended:

```js
'@typescript-eslint/switch-exhaustiveness-check': ['error', {
  allowDefaultCaseForExhaustiveSwitch: true,     // allows `default: return assertNever(x)`
  considerDefaultExhaustiveForUnions: false,     // a default does NOT excuse a missing union case
  requireDefaultForNonUnion: true,
}],
```
`ts-pattern@5.9.2` (10.4M/wk) is allowed for complex nested matching in non-hot code. On hot paths (the SSE event dispatch) use a plain `switch`.

**Branded types.** Use zod 4's `.brand<"X">()`. Parsing is the only way to obtain a branded value, and unbranded assignment is rejected ([zod.dev/api](https://zod.dev/api), via Context7).

```ts
// packages/contracts/src/ids.ts
import * as z from 'zod';
const uuidV7 = z.uuid({ version: 'v7' });          // client_msg_id etc. are UUIDv7 (plan)
export const TurnId = uuidV7.brand<'TurnId'>();           export type TurnId = z.infer<typeof TurnId>;
export const NoteId = uuidV7.brand<'NoteId'>();           export type NoteId = z.infer<typeof NoteId>;
export const InstallId = uuidV7.brand<'InstallId'>();     export type InstallId = z.infer<typeof InstallId>;
export const ProviderId = z.string().regex(/^[a-z0-9-]{2,32}$/).brand<'ProviderId'>();
// Units: integer micros avoid float drift in cost accounting and token buckets.
export const UsdMicros = z.int().nonnegative().brand<'UsdMicros'>();
export const EpochMs   = z.int().nonnegative().brand<'EpochMs'>();
export const TokenCount = z.int().nonnegative().brand<'TokenCount'>();
```
Check `z.uuid({ version })` and `z.int()` against the zod 4.6 API docs at M0 (**UNVERIFIED** signatures). Brands are created only in `packages/contracts` and never through an `as` cast. Ban casts to branded types with `@typescript-eslint/consistent-type-assertions: ['error', { assertionStyle: 'never' }]` outside `*.test.ts` and `contracts/`.

---

## 4. zod 4 at every boundary

Version: `zod@4.6.7` (latest; `4.5` added `.exactPartial()`).

**Boundaries that MUST parse** (each produces `Result<T, ValidationError & { boundary }>` via `safeParse`):

| Boundary | Trust | Notes |
|---|---|---|
| Relay HTTP/SSE responses (`meta\|mood\|delta\|safety\|replace\|quota\|done\|error`) | untrusted network | One `z.discriminatedUnion('type', …)`. Unknown event types return `ValidationError`, which is logged and skipped. They never crash the stream (forward compatibility with N+1 servers). |
| Worker request bodies, headers (`X-App-Version`), attestation payloads | hostile | Parse before anything else. Reject with 400 and a typed error body. |
| **Model output**: structured outputs, mood tags, extraction triples | untrusted (prompt injection) | Plan rule: the extractor rejects imperatives and role words; text ≤200 chars. |
| **Tool-call arguments** from any model/provider | hostile | Parse strictly before policy-tier evaluation. Failures map to `ProviderError{code:'ToolArgsInvalid'}`. |
| On-device model / native module returns (Apple Foundation Models, ML Kit GenAI, llama.rn) | semi-trusted | Native bridges can return `null` or a changed shape after OS updates. |
| **Backup import** (user-owned E2E backup) | hostile | Version field, size caps, `.strict()` objects, migrate-then-parse. |
| SQLite rows | trusted-after-write | Parse **on write**. On read, parse only on migration, import and restore. Each row carries `schema_version` so hot list reads stay O(k) with no per-row validation. |
| SecureStore / KV / MMKV values, persisted Zustand slices | trusted-ish | Versioned. On parse failure, reset that slice (never crash). |
| Expo Router params, deep links, push payloads | untrusted | Params are strings, so parse them into branded IDs. |
| Env / config (`EXPO_PUBLIC_*`, Worker `env`) | build-time | Parse once at startup in the composition root. On failure throw a `Defect` (fail fast). |

Patterns:
```ts
// packages/core/src/validate.ts
import * as z from 'zod';
import { ok, err, type Result } from './result';
import type { ValidationError, Boundary } from './errors';

z.config({ jitless: true }); // explicit: Hermes and Workers can't use new Function; keeps perf deterministic

export function parseAt<S extends z.ZodType>(schema: S, input: unknown, boundary: Boundary)
  : Result<z.output<S>, ValidationError> {
  const r = schema.safeParse(input);
  return r.success ? ok(r.data)
    : err({ kind: 'validation', code: 'SchemaMismatch', boundary,
            paths: r.error.issues.map(i => i.path.join('.')) });  // never include `input` or issue values
}
```
- **`exactOptionalPropertyTypes` interop:** zod's `.optional()` infers `k?: T | undefined`. Use `.exactOptional()` (→ `k?: T`) and `.exactPartial()` in contracts so inferred types line up with the tsconfig flag ([zod.dev/api](https://zod.dev/api), [zod 4.5 blog](https://zod.dev/blog/zod-4-5)).
- **JIT:** zod's compile fast path uses `new Function`. Under `jitless` it stands down gracefully, and it is blocked in Cloudflare Workers anyway ([zod.dev/compile](https://zod.dev/compile)). Reports say Hermes has no `new Function` on device ([zod-compiler npm](https://www.npmjs.com/package/zod-compiler), [expo/exact#128](https://github.com/expo/exact/issues/128)): **UNVERIFIED** against Hermes docs. Set `jitless` explicitly so dev (V8 in Jest) and prod (Hermes) behave the same. PostHog measured jitless as performance-neutral in production ([PostHog PR #95824](https://github.com/PostHog/posthog/pull/95824)).
- **Never** put user content in error messages or logs. `z.prettifyError()` is only for dev tooling and CI output on fixtures.
- `zod/mini` (≈64% smaller in the vendor's bundle tests, [zod.dev/packages/mini](https://zod.dev/packages/mini)) is worth evaluating **for the Worker only**, where bundle size affects cold start. On mobile, one consistent API matters more than about 10 kB.
- `z.toJSONSchema()` snapshots stay the contract-diff mechanism (already in the harness). They also act as the **machine-readable spec** (§12).

---

## 5. tsconfig: strictest workable flags

Facts: TypeScript 6.0 (2026-03-23) made `strict` the default, set `noUncheckedSideEffectImports: true` by default, changed `types` to default to `[]`, made `module` default to `esnext`, and deprecated `moduleResolution: node10` and `baseUrl` ([TS 6.0 release notes](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html), [announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/)). TS 7.0 (Go) went GA 2026-07-08 but **ships no compiler API**. `typescript-eslint@8.74.0` peers on `typescript >=4.8.4 <6.1.0` (registry, today), and its tsgo backend is experimental ([typescript-eslint parser docs](https://typescript-eslint.io/packages/parser/)). **Stay on the 6.x that `npx expo install typescript` pins.** Optionally add `@typescript/native-preview` as a separate fast `typecheck:tsgo` script.

```jsonc
// tsconfig.base.json (root, O-owned). The app extends "expo/tsconfig.base" and then this.
{
  "compilerOptions": {
    "strict": true,                              // default in TS 6, stated explicitly anyway
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,            // arr[i] / record[k] are T | undefined
    "noPropertyAccessFromIndexSignature": true,  // see the Expo env caveat below
    "noImplicitOverride": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "useUnknownInCatchVariables": true,          // part of strict; stated explicitly
    "allowUnreachableCode": false,
    "allowUnusedLabels": false,
    "noUncheckedSideEffectImports": true,        // TS 6 default
    "verbatimModuleSyntax": true,                // forces `import type`; safe with Babel/Metro
    "isolatedModules": true,
    "erasableSyntaxOnly": true,                  // bans enum/namespace/param-properties → Babel, Deno, Node type-stripping safe
    "moduleResolution": "bundler",               // honours package.json "exports" (encapsulation layer 1)
    "module": "esnext",
    "moduleDetection": "force",
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": []                                  // TS 6 default; each package lists its own globals
  }
}
```
Caveats:
- **Expo env vars:** Expo inlines `EXPO_PUBLIC_*` only when accessed with dot notation (`process.env.EXPO_PUBLIC_X`). That is the Expo env-vars guide as I remember it; **UNVERIFIED** this session. `noPropertyAccessFromIndexSignature` forbids dot access on index signatures, so declare each key explicitly in `env.d.ts` (`interface ProcessEnv { EXPO_PUBLIC_RELAY_URL: string }`) and read env only in `composition/config.ts` (a semgrep rule already proposed in plan item 20).
- `noUnusedLocals`/`noUnusedParameters` stay **off** in tsconfig and on in ESLint (`@typescript-eslint/no-unused-vars` with `_` ignore pattern), so a half-written file doesn't break typecheck during development.
- `erasableSyntaxOnly` means **no TS `enum`**. Use `as const` objects plus literal unions, or `z.enum`. This also keeps code portable to the Worker and to Node type-stripping.
- Confirm `expo/tsconfig.base` (SDK 58) doesn't set conflicting `customConditions`/`module`. **UNVERIFIED**, check at M0.

---

## 6. Structured, privacy-safe logging and Sentry

### Options
- `react-native-logs@5.6.0` (2026-02-22, ~260K/wk) offers levels, severity, multiple transports and a `sentryTransport` with `errorLevels` ([README](https://github.com/mowispace/react-native-logs)). It's fine, but it logs free-form `msg: any`, so redaction would be by convention.
- Sentry's own `Sentry.logger` plus `enableLogs` / `beforeSendLog` ([Sentry RN logs](https://docs.sentry.io/platforms/react-native/logs/), via Context7) would tie logging to one vendor, which conflicts with free-first swapability.

### Recommendation: hand-rolled `Logger` port with a typed event catalog (~150 lines)

Privacy **by construction**: the type system makes it impossible to pass message text, note text, names or doses.

```ts
// packages/core/src/log/events.ts. Adding an event is a reviewed contract change.
import type { TurnId, ProviderId, NoteId, InstallId } from '@slowglass/contracts';
import type { AppError } from '../errors';

type Safe = number | boolean | null | TurnId | ProviderId | NoteId | InstallId; // no bare `string`
export interface LogEvents {
  'app.start':            { coldStartMs: number };
  'chat.turn.start':      { turnId: TurnId; providerId: ProviderId; route: 'everyday' | 'sensitive' | 'on-device' };
  'chat.turn.first_token':{ turnId: TurnId; ttftMs: number };
  'chat.turn.end':        { turnId: TurnId; outTokens: number; finished: boolean };
  'provider.retry':       { providerId: ProviderId; attempt: number; delayMs: number; code: AppError['kind'] };
  'provider.fallback':    { from: ProviderId; to: ProviderId };
  'error':                { kind: AppError['kind']; code: string & { readonly __errCode: true } };
  // ...
}
type Check<T> = { [K in keyof T]: { [P in keyof T[K]]: T[K][P] extends Safe | `${string}` ? T[K][P] : never } };
export type SafeLogEvents = Check<LogEvents>; // literal unions allowed, wide `string` rejected

export interface Logger {
  debug<K extends keyof LogEvents>(event: K, attrs: Readonly<LogEvents[K]>): void;
  info <K extends keyof LogEvents>(event: K, attrs: Readonly<LogEvents[K]>): void;
  warn <K extends keyof LogEvents>(event: K, attrs: Readonly<LogEvents[K]>): void;
  error(err: AppError | Defect, ctx?: Readonly<Partial<LogEvents['chat.turn.start']>>): void; // logs kind+code only
}
export interface LogSink { write(rec: Readonly<LogRecord>): void }  // console | ring buffer | sentry | none
```
- **Sinks:**
  - `ConsoleSink` (dev only).
  - `RingBufferSink`: fixed array of 256 records with a head index. O(1) write, O(capacity) space. Backs a user-initiated "Share diagnostics" export that the user can read first, which fits local-first and consent.
  - `SentrySink`: `Sentry.addBreadcrumb({ category: event, level, data: attrs })` and `captureException` for `Defect`. It is registered by the composition root **only after telemetry consent** (founder requirement 2).
- **Errors:** log `kind` + `code` + IDs. **Never** `cause`, `message` or `stack` of provider/SDK errors, because SDK messages can echo prompt text. Defects keep their stack, since stacks carry code locations, not user content.
- **Lint:** ban `console.*` outside `ConsoleSink` (`no-console: error`). Ban direct `@sentry/react-native` imports outside `platform/telemetry/**` (boundaries rule).

### Sentry configuration (defence in depth, `@sentry/react-native@8.38.0`)
```ts
Sentry.init({
  dsn, sendDefaultPii: false,
  attachScreenshot: false, attachViewHierarchy: false,   // the view hierarchy could carry rendered text (UNVERIFIED), so keep it off
  enableLogs: false,                                     // our Logger owns logs
  // no replay integration at all on a chat/health app
  beforeBreadcrumb(b) {
    if (b.category === 'console') return null;            // console args may carry content
    if (b.category === 'fetch' || b.category === 'xhr') { // keep method, status and a templated path only
      const d = b.data ?? {};
      return { ...b, data: { method: d['method'], status_code: d['status_code'], url: templatePath(d['url']) } };
    }
    return ALLOWED_CATEGORIES.has(b.category ?? '') ? b : null;   // allowlist = keys of LogEvents + navigation
  },
  beforeSend(e) {
    delete e.request?.data; delete e.extra; delete e.user;           // no user object; installs are anonymous
    if (e.message && !isCatalogMessage(e.message)) e.message = '[redacted]';
    return scrubStrings(e);  // regex pass: emails, phone numbers, long free text > 120 chars in any string field
  },
});
```
`beforeBreadcrumb`, `beforeSend`, `beforeSendLog` and `sendDefaultPii` behaviour come from the Sentry RN docs via Context7 ([breadcrumbs](https://docs.sentry.io/platforms/react-native/enriching-events/breadcrumbs/), [options](https://docs.sentry.io/platforms/react-native/configuration/options/)). The **canary E2E** (plan item 16) remains the final gate.

**Free-first note:** Sentry's free Developer plan is reported as 5,000 errors/month, 1 user, 5M spans and 5 GB logs, stopping at the limit rather than billing. Those figures come from third-party 2026 pricing guides ([maple.dev](https://maple.dev/guides/sentry-pricing/), [interfere.com](https://interfere.com/guides/sentry-pricing)). **UNVERIFIED** on sentry.io/pricing. Because `LogSink` is a port, swapping to self-hosted GlitchTip or to "local ring buffer only" is a one-file change.

**Worker side:** the same `Logger` interface, with the sink writing one JSON line per event via `console.log` to Workers Logs. The same catalog, so there are no prompt or response bodies, ever.

---

## 7. Module encapsulation, and the "easy adapter" model port as the reference example

### Layer 1: package `exports` (compiler-enforced)
Each workspace package exposes only its public entry, so deep imports fail to resolve under `moduleResolution: bundler`:
```jsonc
// packages/core/package.json
{ "name": "@slowglass/core", "type": "module", "sideEffects": false,
  "exports": { ".": "./src/index.ts", "./testing": "./src/testing/index.ts" } }
```

### Layer 2: `eslint-plugin-boundaries@7.4.5` inside `apps/mobile`
v7 consolidates `element-types`, `entry-point` and `no-private` into **`boundaries/dependencies`** with `policies`. Entry points are restricted via `fileInternalPath`. Policies, the `satisfies Settings/Rules/Config` types and `createConfig` come from the plugin docs via Context7 ([quick start](https://github.com/javierbrea/eslint-plugin-boundaries/blob/master/packages/website/docs/quick-start.mdx), [entry-point migration](https://github.com/javierbrea/eslint-plugin-boundaries/blob/master/packages/website/docs/rules/entry-point.mdx)). Peer: `eslint >=6`.

Proposed app layout:
```
apps/mobile/src/
  app/                     expo-router routes: thin; import only feature public APIs
  features/<name>/         chat, notes, rituals, errands, onboarding, privacy, settings, character, (gamification later)
    index.ts               the ONLY importable file (public API: screens, hooks, types)
    ui/  model/  data/     private
    <name>.spec.md         spec (§12)
  shared/ui|lib/           cross-feature, no feature imports
  platform/<capability>/   adapters: sqlite, secure-store, notifications, telemetry, models/<provider>, attest
  composition/             composition root (O-owned)
```
```js
// eslint.config.mjs (excerpt)
import boundaries from 'eslint-plugin-boundaries';
const elements = [
  { type: 'route',       pattern: 'apps/mobile/src/app/**',               mode: 'full' },
  { type: 'feature',     pattern: 'apps/mobile/src/features/*',           capture: ['feature'] },
  { type: 'shared',      pattern: 'apps/mobile/src/shared/*',             capture: ['lib'] },
  { type: 'platform',    pattern: 'apps/mobile/src/platform/*',           capture: ['capability'] },
  { type: 'composition', pattern: 'apps/mobile/src/composition/**',       mode: 'full' },
];
export const boundariesConfig = {
  plugins: { boundaries },
  settings: { 'boundaries/elements': elements, 'boundaries/include': ['apps/mobile/src/**/*'],
              'import/resolver': { typescript: { project: 'apps/mobile/tsconfig.json' } } },
  rules: {
    'boundaries/dependencies': ['error', {
      default: 'disallow',
      policies: [
        // anything may import packages through their public entry (exports map enforces the rest)
        { allow: { to: { element: { type: ['shared'] } } } },
        { from: { element: { type: 'route' } },       allow: { to: { element: { type: 'feature', fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'feature' } },     allow: { to: { element: { type: 'feature', fileInternalPath: 'index.ts' } } } },
        // features talk to platform ONLY via ports in @slowglass/core; never import platform/*
        { from: { element: { type: 'composition' } }, allow: { to: { element: { type: ['feature', 'platform'] } } } },
      ],
    }],
  },
};
```
Intra-element imports (a feature importing its own `ui/`) must stay allowed. Check the v7 `dependency.relationship` / internal semantics against the v6→v7 migration guide at M0; the exact selector set is **UNVERIFIED**. Optionally pair this with a `no-restricted-imports` pattern `['**/features/*/{ui,model,data}/**']` as a simple belt-and-braces check.

### Layer 3: `dependency-cruiser@18.9.0` (workspace graph, CI)
```js
// .dependency-cruiser.cjs
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    { name: 'mobile-never-imports-brain-or-prompts', severity: 'error',          // plan item 8
      from: { path: '^apps/mobile' }, to: { path: '^packages/(companion-brain|prompts)' } },
    { name: 'core-and-contracts-are-pure', severity: 'error',
      from: { path: '^packages/(core|contracts)/src' },
      to:   { dependencyTypes: ['npm', 'npm-dev'], pathNot: 'node_modules/zod' } },
    { name: 'core-no-app-or-platform', severity: 'error',
      from: { path: '^packages/core' }, to: { path: '^(apps|platform)/' } },
    { name: 'no-sdk-outside-adapters', severity: 'error',                         // model-agnostic (req 4)
      from: { pathNot: '(^packages/model-adapters/|/platform/models/)' },
      to:   { path: 'node_modules/(@anthropic-ai|openai|@google/genai|llama\\.rn)' } },
    { name: 'not-to-test', severity: 'error', from: { pathNot: '\\.test\\.tsx?$' }, to: { path: '\\.test\\.tsx?$' } },
    { name: 'no-orphans', severity: 'warn', from: { orphan: true, pathNot: ['\\.d\\.ts$', '(^|/)app/', 'config\\.(c|m)?[jt]s$'] }, to: {} },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'react-native', 'default'] },
  },
};
```
Running `no-circular` in depcruise (CI and pre-push) instead of `import-x/no-cycle` in ESLint keeps editor linting fast. dependency-cruiser needs Node `^22||^24||>=26` (registry), which matches the harness's Node ≥22.13. The `node_modules/(...)` package names in the SDK rule are illustrative.

### The model port (the "easy adapter" target)
The port lives in `packages/core/src/ports/model.ts` (O-owned). Adapters are one folder each: `packages/model-adapters/<id>` for hosted APIs used by the Worker relay, and `apps/mobile/src/platform/models/<id>` for on-device models. Each adapter has **one config entry** in a registry. The orchestrator's AI research doc owns the details; the standards-relevant shape is:
```ts
export interface ModelCapabilities { readonly tools: boolean; readonly vision: boolean; readonly streaming: boolean;
  readonly contextTokens: TokenCount; readonly promptCaching: boolean; readonly structuredOutput: 'native' | 'tool' | 'none';
  readonly location: 'hosted' | 'on-device' | 'self-hosted' }
export type ModelEvent =                                  // normalized stream: every adapter emits exactly this
  | { type: 'delta'; text: string } | { type: 'tool_call'; id: string; name: string; args: unknown }
  | { type: 'usage'; inTokens: TokenCount; outTokens: TokenCount; cachedTokens: TokenCount }
  | { type: 'stop'; reason: 'end' | 'max_tokens' | 'tool_use' | 'refusal' };
export interface ModelProvider {
  readonly id: ProviderId; readonly caps: ModelCapabilities;
  stream(req: ModelRequest, signal: AbortSignal): AsyncIterable<Result<ModelEvent, ProviderError | CancelledError>>;
}
export type ProviderFactory = (cfg: unknown /* parsed by the adapter's own zod schema */, deps: AdapterDeps) => Result<ModelProvider, ValidationError>;
```
Standards consequences:
- `args: unknown` makes tool-call parsing mandatory (§4).
- Errors are pre-normalized (§2).
- Vendor SDK imports are confined by the depcruise rule `no-sdk-outside-adapters`, so "never hard-wire Claude" is **CI-enforced**.
- Prompt formatting is a per-adapter strategy behind the same request type.
- A **contract test suite** (`packages/core/src/testing/model-provider.contract.ts`) runs against every adapter with recorded fixtures: streaming order, abort, 429/529 mapping, refusal, malformed tool args. Adding a provider means implementing the factory, adding a config entry and passing the shared contract suite plus the eval gate.

---

## 8. Dependency injection: composition root without a framework

- **No container libraries** (inversify, tsyringe). They rely on decorators and `reflect-metadata`; parameter properties are banned by `erasableSyntaxOnly`; and they hide the dependency graph from agents.
- Pattern: **factory functions taking a `deps` object** and returning an interface. The composition root is one pure function that builds the whole graph from parsed config and platform adapters.

```ts
// apps/mobile/src/composition/container.ts (O-owned)
export function createContainer(cfg: AppConfig, p: PlatformAdapters): AppDeps {
  const clock = p.clock, logger = createLogger(cfg.log, p.sinks);
  const db = p.sqlite;                                             // already opened with the SQLCipher key
  const notesRepo = createNotesRepo({ db, clock });
  const models = createModelRegistry(cfg.models, MODEL_FACTORIES, { logger, clock, attest: p.attest });
  return Object.freeze({
    logger, clock,
    notes: createNotesService({ repo: notesRepo, clock, logger }),
    chat:  createChatService({ models, relay: p.relay, notesRepo, logger, clock }),
  });
}
// React: one context, typed selectors; screens never construct services.
const DepsContext = createContext<AppDeps | null>(null);
export function useDeps(): AppDeps { const d = useContext(DepsContext); invariant(d, 'DepsProvider missing'); return d; }
```
- Tests use `createTestContainer(overrides: Partial<AppDeps>)` with fakes from `@slowglass/core/testing`. Worker handlers take `handler(req, env, deps)`, matching the plan's edge-function rule.
- Lifetimes: app singletons are built once. Per-turn objects (an AbortController, a stream accumulator) are created inside services, never in the container.

---

## 9. State management for local-first

### Evidence
| Lib | Latest (npm today) | Status |
|---|---|---|
| `zustand` | 5.1.0 | Active. 5.1: `persist` supports PromiseLike storage and `persist.rehydrate()` returns `Promise<void>` ([release](https://github.com/pmndrs/zustand/releases/tag/v5.1.0)). 99.8M/wk. |
| `@tanstack/react-query` | 5.108.6 | Active, 96M/wk. |
| `jotai` | 3.1.0 | Active, 11.6M/wk. A fine alternative, but pick one. |
| `@legendapp/state` | latest **2.1.15 (2024-08-30)**; v3 is `3.0.0-beta.48` | v3 is still beta after more than two years. **Avoid.** |
| `@tanstack/react-db` / `db` | `1.0.0-rc.1.7` | RC. Ships official RN/Expo SQLite persistence (op-sqlite based) ([TanStack DB releases](https://github.com/TanStack/db/releases), [RC migration](https://tanstack.com/db/latest/docs/guides/migrate-to-1-0-rc)). Revisit after 1.0. SQLCipher compatibility **UNVERIFIED**. |
| `expo-sqlite` | 58.0.18 | `useSQLCipher` config plugin (needs prebuild; not in Expo Go). Run `PRAGMA cipher_version` and fail if null, because unknown pragmas are silently ignored ([Expo SQLite docs](https://docs.expo.dev/versions/latest/sdk/sqlite/)). Change listener via `enableChangeListener`. Drizzle `useLiveQuery` re-runs only on the query's **main table** ([Drizzle Expo SQLite](https://orm.drizzle.team/docs/sqlite/connect-expo-sqlite)). |
| `@op-engineering/op-sqlite` | 0.52.1 | SQLCipher via `"op-sqlite": { "sqlcipher": true }`. `reactiveExecute({ query, fireOn: [{ table, ids? }], callback })` fires **only for writes inside transactions** ([op-sqlite reactive queries](https://op-engineering.github.io/op-sqlite/docs/reactive_queries/)). SQLCipher plus reactive support per DeepWiki (third-party): **UNVERIFIED**. |

### Recommendation (the four kinds of state)
1. **Durable domain state** (Field Notes, shot log, rituals, transcripts, outbox, gamification events): **encrypted SQLite**, accessed only via repository ports in `core`. Writes always go through a `transaction()` helper, which is also what op-sqlite reactivity needs. The SQLite driver choice (expo-sqlite vs op-sqlite) belongs to the storage research. This standard keeps it swappable.
2. **Reactive reads:** a tiny `LiveQuery` port.
   ```ts
   export interface LiveQuery<T> { get(): T; subscribe(onChange: () => void): () => void }  // useSyncExternalStore contract
   // repo.watchRecentNotes(limit) -> LiveQuery<readonly Note[]>; driver adapter maps table-change hooks to invalidation
   export function useLive<T>(q: LiveQuery<T>): T { return useSyncExternalStore(q.subscribe, q.get, q.get); }
   ```
   Invalidation is table-granular, coalesced per microtask, and recomputes with keyset-paginated queries (§13). `get()` must return a **referentially stable** snapshot between changes.
3. **Ephemeral UI and session state** (streaming turn buffer, composer draft, sheet state, temperament slider preview): **Zustand**. Use **one store per feature**, created in `features/<x>/model/`, exposed only through hooks in `index.ts`, with selectors plus `useShallow` for derived arrays. `persist` is only for small preferences, uses a versioned zod `migrate`, and stores in KV/SecureStore, **never** transcript or health text.
4. **Network state** (relay calls, entitlements/bootstrap, attestation): **TanStack Query** with `networkMode: 'offlineFirst'`. Its persister must **not** persist content-bearing queries (consistent with [03-raw-review-1.md](./03-raw-review-1.md)).

**Gamification extensibility (no design):** keep an append-only, typed `events` table (`id UUIDv7, type, schema_version, occurred_at, payload_json`) whose payload is a zod discriminated union in contracts. Future gamification (brumation etc.) becomes a *projection* over events: a pure function plus a materialized table, added without migrating existing tables.

---

## 10. try/catch only at boundaries, immutability, naming, size limits (the ESLint config)

Base: the harness's `eslint-config-expo/flat` + `typescript-eslint` `strictTypeChecked` + Prettier on **ESLint 9.x** (Expo lags 10). Peers checked today: `typescript-eslint@8.74.0` (eslint ^8.57||^9||^10), `eslint-plugin-functional@10.0.1` (eslint ^9||^10, Node ≥20), `eslint-plugin-check-file@3.3.2` (eslint ≥9), `eslint-plugin-boundaries@7.4.5` (eslint ≥6).

```js
// eslint.config.mjs (root, O-owned). Additions to the harness config.
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import functional from 'eslint-plugin-functional';
import checkFile from 'eslint-plugin-check-file';
import { boundariesConfig } from './tooling/eslint/boundaries.mjs';

const BOUNDARY_FILES = [
  '**/platform/**', '**/adapters/**', '**/model-adapters/**', '**/composition/**',
  '**/*.boundary.{ts,tsx}', '**/app/**/_layout.tsx', 'workers/**/src/index.ts', 'packages/core/src/result.ts',
];

export default defineConfig([
  // ...harness base (expo, prettier, tseslint.configs.strictTypeChecked, projectService)...
  boundariesConfig,
  { files: ['**/*.{ts,tsx}'],
    plugins: { 'check-file': checkFile },
    rules: {
      // errors & async
      '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true }],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/prefer-promise-reject-errors': 'error',
      '@typescript-eslint/use-unknown-in-catch-callback-variable': 'error',
      'no-restricted-syntax': ['error',
        { selector: 'TryStatement', message: 'try/catch only in boundary files; use fromPromise/fromThrowable → Result.' },
        { selector: 'TSEnumDeclaration', message: 'Use `as const` + literal union or z.enum.' },
        { selector: "CallExpression[callee.object.name='JSON'][callee.property.name='parse']", message: 'Use parseJsonAt() (Result + zod).' }],
      // types
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/prefer-readonly': 'error',
      // naming
      '@typescript-eslint/naming-convention': ['error',
        { selector: 'default', format: ['camelCase'], leadingUnderscore: 'allow' },
        { selector: 'variable', modifiers: ['const', 'global'], format: ['camelCase', 'PascalCase', 'UPPER_CASE'] },
        { selector: 'function', format: ['camelCase', 'PascalCase'] },             // PascalCase = components
        { selector: 'typeLike', format: ['PascalCase'] },
        { selector: 'interface', format: ['PascalCase'], custom: { regex: '^I[A-Z]', match: false } },
        { selector: 'variable', types: ['boolean'], format: ['PascalCase'], prefix: ['is', 'has', 'should', 'can', 'did', 'will'] },
        { selector: ['objectLiteralProperty', 'typeProperty'], format: null }],      // wire formats / event names
      'check-file/filename-naming-convention': ['error', { '**/*.{ts,tsx}': 'KEBAB_CASE' }, { ignoreMiddleExtensions: true }],
      'check-file/folder-naming-convention': ['error', { 'apps/mobile/src/**/': 'KEBAB_CASE' }],  // expo-router (group)/[param] dirs need an ignore (UNVERIFIED option)
      // size & complexity
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 10], 'max-depth': ['error', 3], 'max-params': ['error', 3],
      'max-nested-callbacks': ['error', 3],
      'no-console': 'error',
      'no-param-reassign': ['error', { props: true }],
    } },
  { files: ['**/*.tsx'], rules: { 'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }] } },
  { files: BOUNDARY_FILES, rules: { 'no-restricted-syntax': 'off' } },   // re-add the enum/JSON selectors here in the real file
  // Pure packages: no throw (except Defect helpers), deep immutability on data
  { files: ['packages/{core,contracts,companion-brain}/src/**/*.ts'],
    plugins: { functional },
    rules: {
      'functional/no-throw-statements': 'error',
      'functional/immutable-data': ['error', { ignoreClasses: true, ignoreImmediateMutation: true }],
      'functional/no-let': ['error', { allowInForLoopInit: true }],
    } },
  { files: ['packages/core/src/errors.ts'], rules: { 'functional/no-throw-statements': 'off' } },
  { files: ['**/*.test.{ts,tsx}', '**/testing/**'],
    rules: { 'max-lines': 'off', 'max-lines-per-function': 'off', '@typescript-eslint/consistent-type-assertions': 'off', 'no-restricted-syntax': 'off' } },
  globalIgnores(['dist/**', '.expo/**', '**/*.generated.ts']),
]);
```
Notes:
- **Global handlers** are the outermost boundary. `@sentry/react-native` installs JS global error and unhandled-rejection handling; no code of ours should call `ErrorUtils.setGlobalHandler`. That Sentry installs these handlers by default is **UNVERIFIED** this session.
- **Immutability:** type-level `readonly` / `ReadonlyArray` everywhere in contracts and domain code, plus `functional/immutable-data` in pure packages. `Object.freeze` only on singletons (the container, config, `OK_VOID`), **not** on hot-path data. No Immer: Zustand updates are small, and spread updates are clearer for agents. `prefer-immutable-types` is deferred because it is noisy (its `enforcement` option is configurable) and can be introduced later.
- **Naming beyond lint:**
  - Event names `domain.noun.verb`.
  - Error codes PascalCase literals.
  - Branded IDs `XxxId`.
  - Result-returning functions are verbs (`loadNote`, `saveShot`). Booleans are predicates.
  - Hooks `useX`. Factory functions `createX`. Ports `XxxPort` only when a name collides; otherwise use plain nouns (`Clock`, `Logger`, `ModelProvider`).
  - No barrel files except a feature or package `index.ts`; nested barrels hurt Metro and tree-shaking.
- **Lint performance:** typed linting with `projectService` across a monorepo is slow. Run full typed lint in CI and on pre-push. Pre-commit lints only staged files (already in the harness).

---

## 11. React error boundaries

- **Expo Router:** any route file may `export function ErrorBoundary({ error, retry }: ErrorBoundaryProps)`, where `retry: () => Promise<void>` re-renders the route. Priority order: screen export, then navigator prop (`unstable_screenErrorBoundary`), then `unstable_settings.screenErrorBoundary` in `_layout`. Nested layouts inherit unless set to `null` ([Expo Router error handling](https://docs.expo.dev/router/error-handling/), [API](https://docs.expo.dev/versions/latest/sdk/router/)). The `unstable_*` APIs may change; prefer per-screen exports via one shared component.
- **Sentry:** once a boundary renders its fallback, React treats the error as handled, so Sentry needs explicit wiring. Either use automatic wrapping via `getSentryExpoConfig` or call `captureException` in the fallback ([Sentry Expo Router guide](https://docs.sentry.io/platforms/react-native/guides/expo/tracing/instrumentation/expo-router/)).
- **Placement plan:**
  1. Root `app/_layout.tsx` is the last resort: a static painted Hollis ("The glass has fogged. Let's wipe it."), Restart, and *Share diagnostics*.
  2. One boundary per route group: `(onboarding)`, `(glasshouse)`, `(pane)` chat, `(notebook)`, `(settings)`.
  3. Component-level `react-error-boundary@6.1.6` around:
     - **the character renderer** (Skia/Reanimated; fallback is the static PNG for the current mood);
     - **each chat message renderer** (one malformed message must not blank the transcript);
     - the Week Dial chart;
     - each widget-like card.
  4. **The crisis card entry point (988/741741/911) lives in the root layout, outside every boundary.** It needs no network, no model and no DB. A crash anywhere must never hide it. Add this as a Maestro test: force-throw in chat, then assert the crisis affordance is still visible.
- Boundaries don't catch event-handler or async errors. Those go through `Result`, and the UI renders an inline, Hollis-voiced state from `userMessageKey(e)`. A **defect** thrown in a handler reaches the global handler, which reports it to Sentry (consent-gated) and shows a toast.

---

## 12. Spec-driven development (specs before code)

For each feature slice:
1. **Spec PR first:** `apps/mobile/src/features/<x>/<x>.spec.md` (or `docs/specs/NNN-<x>.md` for cross-cutting work) containing:
   - Problem and user stories.
   - **Contracts:** zod schemas, proposed to O as a `contracts:` diff.
   - State machine (states, events, guards) as a table.
   - **Error table:** every failure mapped to an `AppError` `kind/code`, plus the UX for each.
   - **Data classification** of every field: P0 public, P1 personal, P2 health/content. P2 must not leave the device unencrypted and never reaches logs.
   - **Complexity budget** for hot paths.
   - Acceptance criteria written as Given/When/Then, each named after the test that will prove it.
   - Eval impact, if any prompt or model behaviour changes.
2. **Tests next**, red: contract tests, unit tests from the error table, RNTL tests from the acceptance criteria.
3. Implementation. 4. The PR template has a "Spec:" link line and "Spec updated?" checkbox; CI fails if a feature folder changes without its `.spec.md` mtime/diff (simple script; **proposal**).
JSON-Schema snapshots from `z.toJSONSchema()` are the machine-readable half of every spec.

---

## 13. Hot paths: data structures, algorithms, time/space bounds

Convention: hot-path functions carry `/** @complexity time O(…) space O(…), n = … */`, and each has a micro-benchmark (`vitest bench` in pure packages). CI fails on regressions beyond a generous threshold. The thresholds are a proposal, measured on a low-end Android device during W4/W6.

| Hot path | Structure / algorithm | Bound |
|---|---|---|
| SSE parsing (client and Worker relay) | Incremental decoder: keep a `string` remainder and scan only new bytes for `\n\n` with `indexOf` from the last scan offset. Never re-scan or re-concat the whole buffer. Cap the event size (64 KB) to stop memory DoS. | O(c) per chunk of length c; O(max event) space |
| Event dispatch | `switch` on `type` after `parseAt` (zod, jitless) | O(fields) per event |
| Streaming text into UI | Append deltas into a `string[]` chunk buffer and flush to state **once per animation frame** (`requestAnimationFrame`). Re-renders drop from one per token to one per frame. | O(1) amortized append; O(n) total join |
| Transcript / message list | Normalized `Map<MessageId, Message>` plus an ordered `MessageId[]`. Virtualized list (FlashList v2 / LegendList: candidates, versions **UNVERIFIED**). Keyset pagination `WHERE (created_at,id) < (?,?) ORDER BY created_at DESC, id DESC LIMIT 50` on a composite index. | O(log n + k) per page; O(window) render |
| Field Notes search (on device) | SQLite FTS5 inverted index (FTS5 availability in SQLCipher builds **UNVERIFIED**; fallback is a LIKE prefix over an indexed column) | O(log n + matches) |
| Local semantic memory (if on-device embeddings) | Exact brute-force cosine over Float32Array rows. For n ≤ 10k notes × d = 384 that's about 3.8M multiply-adds per query, a few ms (estimate). No ANN index needed (consistent with plan item 7). | O(n·d) time, O(n·d) space |
| Anti-repetition avoid list | Rolling 64-bit n-gram hashes in a bounded `Set`, with FIFO eviction via a ring buffer of the last K utterances | O(len) per candidate, O(K·len) space |
| Crisis lexical pre-screen (<10 ms budget) | Aho–Corasick automaton built once at startup over the normalized lexicon. Text normalization (case fold, diacritics, leetspeak map) in a single pass. Avoid a giant alternation regex, since Hermes regex is reported slow (DEV.to benchmark, **UNVERIFIED**). | O(text + matches), O(lexicon) space |
| Per-install token bucket (relay) | `{tokens, lastRefillMs}` with lazy refill on access | O(1) time, O(1) per install |
| Global cost circuit breaker | Sliding window of per-minute buckets in a fixed ring (60 slots) | O(1) update, O(60) space |
| Upstream retry | Exponential backoff with **full jitter** (`delay = random(0, min(cap, base·2^attempt))`), honouring `retryAfterMs`, with an attempt cap. Only `isRetryable(e)` errors qualify. | O(attempts) |
| Caches (prompt prefix fingerprints, persona cards) | LRU on `Map` insertion order (delete and re-set on hit) | O(1) get/set, O(capacity) |
| Log ring buffer | Fixed array plus head index | O(1) write |
| Outbox (offline queue) | SQLite table keyed by UUIDv7 (time-ordered), dequeue `ORDER BY id LIMIT 1`, idempotent `client_msg_id` | O(log n) |

---

## 14. Open items for O / M0
1. Confirm `expo/tsconfig.base` (SDK 58) compatibility with `verbatimModuleSyntax`, `erasableSyntaxOnly` and `noPropertyAccessFromIndexSignature` (Expo env dot-access).
2. Confirm eslint-plugin-boundaries v7 intra-element semantics and `fileInternalPath` with a two-feature fixture repo; keep the `no-restricted-imports` fallback.
3. Pick the SQLite driver (storage research), then implement the `LiveQuery` adapter and verify reactivity works with SQLCipher on device.
4. Verify Sentry free-plan limits on sentry.io and that `attachViewHierarchy` is off by default.
5. Hermes check: `AbortSignal.any/timeout`, `Error.cause` and `new Function` availability in an SDK 58 release build (one spike, 30 minutes).
6. Write ADR-0007 "Errors as values" (Result + taxonomy + boundaries) and ADR-0008 "Module boundaries" so every stream inherits these rules from CLAUDE.md.

## Sources
- npm registry API (versions, dates, peers, downloads), queried 2026-12-06: `registry.npmjs.org/<pkg>`, `api.npmjs.org/downloads/point/last-week/<pkg>`
- TypeScript 6.0: https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html · https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/
- typescript-eslint parser / tsgo: https://typescript-eslint.io/packages/parser/ · switch rule: https://typescript-eslint.io/rules/switch-exhaustiveness-check/
- zod: https://zod.dev/api · https://zod.dev/blog/zod-4-5 · https://zod.dev/compile · https://zod.dev/packages/mini · https://zod.dev/v4 · jitless discussions https://github.com/colinhacks/zod/issues/5789 · https://github.com/PostHog/posthog/pull/95824 · https://www.npmjs.com/package/zod-compiler · https://github.com/expo/exact/issues/128
- neverthrow status: https://security.snyk.io/package/npm/neverthrow · https://intel.aikido.dev/packages/npm/neverthrow · https://www.pkgpulse.com/guides/effect-ts-vs-fp-ts-vs-neverthrow-2026
- Effect 4: https://www.infoq.com/news/2026/11/effect-4-0-release/ · Hermes notes https://github.com/the-dr-lazy/delmir/issues/17
- better-result: https://github.com/dmmulroy/better-result · https://better-result.dev/
- eslint-plugin-boundaries: https://github.com/javierbrea/eslint-plugin-boundaries (quick-start, rules/entry-point, migration guides)
- eslint-plugin-functional: https://github.com/eslint-functional/eslint-plugin-functional (README, CHANGELOG)
- Expo Router errors: https://docs.expo.dev/router/error-handling/ · https://docs.expo.dev/versions/latest/sdk/router/
- Sentry RN: https://docs.sentry.io/platforms/react-native/enriching-events/breadcrumbs/ · https://docs.sentry.io/platforms/react-native/logs/ · https://docs.sentry.io/platforms/react-native/configuration/options/ · https://docs.sentry.io/platforms/react-native/guides/expo/tracing/instrumentation/expo-router/
- Sentry pricing (third-party, UNVERIFIED): https://maple.dev/guides/sentry-pricing/ · https://interfere.com/guides/sentry-pricing
- react-native-logs: https://github.com/mowispace/react-native-logs
- Zustand 5.1: https://github.com/pmndrs/zustand/releases/tag/v5.1.0
- TanStack DB: https://github.com/TanStack/db/releases · https://tanstack.com/db/latest/docs/guides/migrate-to-1-0-rc
- expo-sqlite: https://docs.expo.dev/versions/latest/sdk/sqlite/ · Drizzle live queries: https://orm.drizzle.team/docs/sqlite/connect-expo-sqlite
- op-sqlite reactive queries: https://op-engineering.github.io/op-sqlite/docs/reactive_queries/
- Hermes AbortSignal reports (UNVERIFIED): https://github.com/vercel/eve/issues/3719
