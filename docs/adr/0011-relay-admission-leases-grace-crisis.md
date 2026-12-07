# ADR-0011: Relay on Workers: admission, leases, session grace, crisis exemption and RevenueCat key scopes

- Status: accepted (M0, 2026-12-07). The numbers are config and need the founder's sign-off (06 §12 item 4).
- Deciders: founder (plan amendment A5), O, W5
- Related: constitution C2 and C3, 06 §5.1–§5.5, SPEC-006, SPEC-007, SG-CRS-006

## Context and Problem Statement

Without accounts, the relay must still stop abuse and bound spend, on the Cloudflare Workers Free plan (10 ms CPU, 100k requests/day). Rate limits must never hurt a real user mid-conversation, cut a reply, or refuse someone in crisis. A client must not be able to buy unmetered Sonnet by labelling a turn "crisis".

## Considered Options

1. A per-request rate limit (GCRA) on every model step.
2. Hard daily caps checked on every turn.
3. **Attested anonymous install IDs; one cost-denominated token bucket per install, checked only at session admission; signed turn leases for tool steps; a session grace; a relay-evidenced crisis exemption with a bounded safety bucket.**

## Decision Outcome

Chosen option 3, on Cloudflare Workers with SQLite-backed Durable Objects (this also records "relay on Workers", which SPEC-025 cites as ADR-0011).

- **Identity:** App Attest / Play Integrity at `/v1/register`. Devices that cannot attest get a probation tier with the same model family, never a block.
- **Admission:** a turn's first step makes exactly **one** `InstallDO.admit` call that writes **one row**. The bucket is a continuous-refill µUSD bucket that may go into debt. Quotas, the ink meter and breaker levels are read only when a **session** starts.
- **Session grace:** inside an admitted session there is no `quota` refusal for `GRACE_TURNS` (default 8) further turns; Hollis winds down in his own voice.
- **Leases:** `admit` reserves for the whole tool loop and returns an HMAC lease in the `meta` frame. Steps 2..n carry it and make 0 DO calls. Receipts with a monotonic `seq` carry refunds only; the relay settles overruns itself in `ctx.waitUntil()`.
- **Crisis exemption (C3):** granted only on the relay's own evidence (its L0 copy, its L2 label, or a relay-set `crisisUntil`). Exempt turns debit a separate safety bucket ($1/day, `SAFETY_MAX_TURNS` 200), are never refused, and are still answered when it is empty. A device label alone is metered as `chat.everyday`.
- **Spend breaker:** per-tier pools in `SpendDO`; levels L1–L3 apply to new sessions only.
- **RevenueCat key scopes:** the Worker holds a **read-only** key for entitlement checks; a separate key scoped to customer deletion is used only by `/v1/forget-device`. Both are set by the founder (ADR-0006).

### Consequences

- Good: Hollis always finishes his thought; abuse limits sit about 10× above heavy real use.
- Good: the happy path costs one DO request and one row write per turn.
- Bad: the Free plan's 00:00 UTC reset is a fleet-wide wall. Workers Paid ($5/mo) from the first public build is the plan of record, pending the founder (C9).

### Confirmation

- Workers-runtime tests (`@cloudflare/vitest-plugin`) for `rowsWritten == 1` per admit and for duplicate turn rejection (`relay/src/routes/turn.test.ts`).
- SPEC-006 properties P1–P8 (model-based) when W5 implements real buckets.
- M0 status: admission is a stub that always admits on the probation path and returns a lease.
