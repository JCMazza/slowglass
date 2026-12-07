# ADR-0007: Errors are values, with one taxonomy

- Status: accepted (M0, 2026-12-07)
- Deciders: O
- Related: constitution C5, STANDARDS §4, SPEC-001, `packages/core/src/{result.ts,errors/**}`

## Context and Problem Statement

Failures in Slowglass are ordinary: no network, a locked phone, an overloaded model, a missing consent. Exceptions hide these from the type system, so callers forget them, and an uncaught throw in a stream can cut Hollis off mid-reply. User-facing copy, retry behaviour and logging all need to know exactly which failure happened, without reading free-text messages.

## Considered Options

1. Exceptions with error subclasses.
2. A third-party Result library (neverthrow, Effect).
3. **A small hand-rolled `Result<T, E>` (~80 lines) and one closed `AppError` union, with policy as exhaustive switches.**

## Decision Outcome

Chosen option 3.

- `packages/core/src/result.ts`: `ok`, `err`, `map`, `mapErr`, `andThen`, `all`, `fromPromise`, `fromThrowable`, in early-return style.
- `AppError` kinds: `validation | storage | network | provider | platform | consent | safety | domain | cancelled`, each with a closed list of codes. `ProviderCode` includes `StreamDropped`.
- Bugs are a thrown `Defect` and are never returned as values.
- `isRetryable`, `PROVIDER_POLICY` and `userMessageKey` are each one exhaustive switch, checked with `assertNever` and `switch-exhaustiveness-check`. After the first token, a transient provider error is silent while a fallback remains and maps to CHAT-02 ("picking it back up") once the chain is spent (C2). `userMessageKey(e, ctx)` is a thin wrapper over SPEC-025's `resolveCatalogueId`.
- `try/catch`, `JSON.parse` and enums are banned outside boundary files (adapters, platform, composition, route layouts, Worker entry points). The relay has exactly one top-level try/catch that maps any throw to `{kind, code}` and never logs `.message`.
- SPEC-025 extends the user-visible side with the error-copy catalogue (`CatalogueId`, `ERROR_COPY`), proposed to O.

### Consequences

- Good: every failure is visible in types, testable and safe to log by kind and code.
- Bad: a little more ceremony at call sites; mitigated by the early-return helpers.

### Confirmation

- ESLint `no-restricted-syntax` (try, enum, `JSON.parse` outside boundaries) and `functional/no-throw-statements` in the pure packages, proven on `tooling/lint-fixtures` by `pnpm lint:fixtures`.
- `packages/core/src/errors/errors.test.ts` and `result.test.ts` (Vitest).
