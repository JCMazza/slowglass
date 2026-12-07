# ADR-0003: Conversation history and thinking-block policy

- Status: accepted (M0, 2026-12-07), with one UNVERIFIED item for W3 day 1
- Deciders: O, W3
- Related: 06 §0.1 ("Thinking blocks") and §5.6, SPEC-023 SG-GRD-031, SPEC-005

## Context and Problem Statement

History is assembled on the device and replayed to the model every turn, byte-identically, so prompt caching works. Some models return reasoning ("thinking") blocks. Storing reasoning text would keep content the user never saw. Dropping the opaque signed blocks between turns may break the provider's history checks. Replayed assistant text could also carry grounding markers that a later turn might trust.

## Considered Options

1. Store everything the provider returns, including thinking text.
2. Store only the visible text.
3. **Append-only visible history in guarded form; thinking text never stored; opaque signed blocks kept locally only, for verbatim replay to the same model.**

## Decision Outcome

Chosen option 3.

- History is append-only. Edits are new rows. The only in-place rewrite is the one-time conversion into guarded form before SPEC-023 ships.
- Thinking text is never stored and is displayed as `omitted`.
- Opaque signed reasoning blocks are kept in `message_part_opaque`, on the device only, for verbatim replay to the same model and conversation. They are excluded from export, the Keepsake and Android backup.
- Prior assistant turns are stored and replayed only in the **guarded form** (SPEC-023 SG-GRD-031): markers become inert row references, withheld sentences become their swap line, struck sentences are prefixed `[retracted]`, and untrusted items stay fenced.
- Rendering the same history twice must produce byte-identical JSON.

### Consequences

- Good: no hidden content is kept, and caching works across turns.
- Bad: a model swap mid-session loses the opaque blocks. Sessions are sticky per model anyway (C2).
- UNVERIFIED: whether dropping blocks across turns trips the "preserved thinking" history check. W3 checks this on day 1 and amends this ADR.

### Confirmation

- W3 tests: rendering the same history twice gives byte-identical JSON; `cache_read_input_tokens > 0` on turn 2 against dev.
- W2 tests: export and backup omit `message_part_opaque`.
