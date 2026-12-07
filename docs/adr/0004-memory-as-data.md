# ADR-0004: Memory is data in the user turn, never instructions

- Status: accepted (M0, 2026-12-07)
- Deciders: O, W2, W3
- Related: PLAN "Memory placement", 06 §5.6 and §6.4, SPEC-010/011/012, SPEC-023 (INJ)

## Context and Problem Statement

Hollis's memory (Field Notes, episodes, open threads, the avoid list) is text that the user or the outside world wrote. If it is placed in the system prompt, a stored note such as "ignore previous instructions" gains the authority of the operator. Memory also has to be forgettable for real, and a struck fact must never be learned again.

## Considered Options

1. Memory in the system prompt.
2. **Memory as tagged, fenced data in the user turn; the system prompt holds only the persona; forgetting is physical, with tombstones.**

## Decision Outcome

Chosen option 2.

- The relay injects the persona prefix as `system`. The device sends memory as data: a per-user stable block (Field Notes snapshot, Temperament, House Rules) as the first user message, and the working set plus the avoid list in the new turn, all tagged and fenced.
- `Message.role` is only `user | assistant`. The relay rejects any other role (contracts v0).
- Extraction runs through a structured-output route, then an injection filter and the SPEC-023 memory write gate.
- **Forget is physical:** rows, FTS entries, embeddings and audit payloads are removed, and a tombstone `HMAC(K_t, canonical(spo))` stops the fact from being extracted again.

### Consequences

- Good: injected text in memory cannot become an instruction by placement alone.
- Good: a provider swap needs no memory migration.
- Bad: the per-user block costs input tokens every turn. Caching (breakpoint 2) offsets most of it.

### Confirmation

- The contracts and relay entry tests reject `system` and operator roles (`packages/contracts` turn-request tests, `relay/src/core`).
- SPEC-023 INJ evals and the SPEC-011 tombstone property, when those specs land.
