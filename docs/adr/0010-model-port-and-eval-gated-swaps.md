# ADR-0010: One model port, a generated adapter manifest and eval-gated swaps

- Status: accepted (M0, 2026-12-07)
- Deciders: founder (plan amendment A4), O, W3
- Related: constitution C4, 06 §4, SPEC-003, SPEC-PROCESS §11, `packages/core/src/ports/model.ts`

## Context and Problem Statement

Claude is the default brain, but the founder wants to switch providers, add on-device or self-hosted models, fine-tunes and VLMs without rewriting features. Two things must both be true: adding a model is cheap, and changing which model Hollis uses is deliberate, because a swap can change his voice, safety and grounding.

## Considered Options

1. Call the Anthropic SDK directly from feature code.
2. A third-party abstraction (Vercel AI SDK, LangChain) in the app.
3. OpenRouter as a single gateway (5.5% fee and an extra data processor).
4. **One `ModelProvider` port with normalized events and capability descriptors; one adapter folder per provider; a generated adapter manifest; swaps gated by the conformance kit and evals.**

## Decision Outcome

Chosen option 4.

- **Port:** `ModelProvider.stream(req, signal)` yields normalized events. `ProviderKind` is a branded string. `ModelRequest` carries `toolChoice` (`auto | none | required | {name}`), `sampling` and `operatorNotes`. `Message.role` is `user | assistant` only. Image parts are base64 or an `image_ref`.
- **Capabilities** (context, output, tools, vision, caching, price) drive budgets and the router; no feature names a model.
- **One route table** with `locality: device | relay` per chain entry (`packages/contracts/src/routes`). `resolveChain()` is a pure filter over capabilities, consent recipients, data policy, breakers, the eval lock and the Same Friend pin.
- **Adapters:** each lives in one folder with an `adapter.json` naming its `providerKind`, runtime and the SDK packages it alone may import. `scripts/gen-adapters.ts` generates `adapters.manifest.ts`, the dependency-cruiser and ESLint SDK rules and `tooling/adapter.schema.json`. M0 adapters: `anthropic` (official SDK, `maxRetries: 0`), `openai-compat`, `ollama` (plain fetch, dev only) and `fixture`.
- **Swaps are gated:** conformance kit (no network) → a `PromptProfile` → `evals:full` meeting every threshold → an `evals/eval-lock.json` entry (with `guardProfile`, SPEC-023) → rollout 5% → 25% → 100% of new sessions → Same Friend Pledge notice on persona routes. CI fails if any route names an unlocked pair; remote config can only choose among locked pairs.

### Consequences

- Good: adding a model touches one folder, one config entry and the eval lock.
- Good: vendor SDKs cannot leak; streams look the same to the app whatever the provider.
- Bad: provider-specific features (server-side fallbacks, web search) are reached only through capability flags, which adds a little indirection.

### Confirmation

- Generated SDK rules in dependency-cruiser and ESLint; `pnpm gen:check` in CI.
- The conformance kit (`packages/core/src/testing`) runs against every adapter, including the mid-stream 529 golden (seamless continuation, no `replace`) and the forced-tool-choice golden.
- `routes-locked` and the `resolveChain` non-empty property join CI when `evals/eval-lock.json` exists (W6/W3).
- The `adapter-swap.e2e` test (W3): adding a dummy device adapter changes only its folder, config and the eval lock.
