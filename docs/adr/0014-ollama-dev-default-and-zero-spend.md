# ADR-0014: A local Ollama model is the dev brain; zero spend until "ready"

- Status: accepted (M0, 2026-12-07)
- Deciders: founder (orchestrator overrides in the M0 brief; plan amendment A3), O, W3
- Related: constitution C9, ADR-0010, `relay/README.md`, `relay/config/models.ts`, `docs/FOUNDER-CHECKLIST.md`

(ADR-0013 is reserved for the SPEC-023 guard engine.)

## Context and Problem Statement

The founder ruled that nothing is spent until they say "ready": no paid LLM calls, no store accounts, no paid plans. Development still needs a real model to talk to, so persona, streaming, tool loops and failure paths can be exercised end to end, and CI needs determinism.

## Considered Options

1. Use the Anthropic API in dev with a small budget.
2. Fixture transcripts only.
3. A free hosted tier from another provider (adds a data processor and an account).
4. **A local Ollama model behind the same `ModelProvider` port as the default dev route, with fixture mode for tests and CI; the Claude adapter built and contract-tested on recorded streams but disabled.**

## Decision Outcome

Chosen option 4.

- The dev route `dev.local` resolves to `ollama-local` → `fixture`. Ollama's OpenAI-compatible API on `localhost:11434` is reached by plain `fetch` in `relay/src/adapters/llm/ollama` (no SDK).
- The model is `qwen3.5:4b` (Q4, about 3.3 GB), chosen to fit the 8 GB RTX 4070 with room for a 16k KV cache. Measured through `wrangler dev`: first frame after 50 ms, about 70–80 tokens/s warm, about 74 s for the first cold load.
- `LLM_MODE=fixture` gives deterministic transcripts for tests, Maestro and CI. CI never calls a model.
- The Anthropic adapter is complete and passes the conformance kit against hand-written goldens. Every Claude entry in `relay/config/models.ts` stays `enabled: false` and its capability values are UNVERIFIED until the founder enables the API.
- A production Worker refuses `dev` and `fixture` modes and never reaches Ollama.
- **Zero spend in practice:** the Android emulator instead of devices and store builds; `wrangler dev` instead of a deployed relay; GitHub Actions Free with ubuntu-slim jobs; no Workers Paid, custom domain, Apple or Google account until the founder approves. Each deferred paid item is listed in `docs/FOUNDER-CHECKLIST.md`.

### Consequences

- Good: $0 development with a real, streaming model and real failure modes.
- Bad: a 4B local model is far weaker than Haiku or Sonnet. Persona and grounding quality cannot be judged on it (it already invented "notes" about the user in M0); evals that gate releases run only on the real routes after "ready".
- Bad: dev depends on the founder's GPU; others use fixture mode.

### Confirmation

- `relay/src/adapters/llm/ollama/ollama.test.ts` runs against captured local streams in workerd.
- The relay env-guard tests prove production refuses `dev` and `fixture`.
- `relay/config/models.ts`: Claude entries `enabled: false` until the founder's go.
