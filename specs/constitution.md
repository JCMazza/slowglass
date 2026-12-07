# Slowglass constitution

Status: **proposed** (M0, 2026-12-07). Owner: O. Every spec, ADR and PR is reviewed against these articles.

- **Sources.** C1–C9 are 06 §1 as amended by the final editorial review (C2 and C3 in particular). C10–C13 write down the founder's non-negotiables from `docs/PLAN.md` amendments A3, A7, A8, A11 and A12 and from `CLAUDE.md`. Where 06 and SPEC-PROCESS §2 phrase an article differently, this file is the one text. SPEC-PROCESS §2 should point here once O lands that edit.
- **Changing an article** needs an ADR and the founder's approval. Adding a stricter rule inside one spec does not.
- **How to cite:** write `C3` in a spec's §12 or a PR description. The spec critic checks every article that applies (SPEC-PROCESS §6).

---

## C1. Local-first with proven parity

Data that can live on the device does, but only where a stated parity argument holds (06 §3). A spec that moves anything off the device names the quality it would lose locally, with an eval or bench number. A spec that moves something onto the device shows parity the same way. A gap is either closed or recorded as "worse, accepted" with the founder's sign-off. There are no accounts and no sign-up; the relay is stateless and stores no content.

**Consent before data leaves.** Every off-device flow names its `DataRecipient`, its consent purpose and its retention. A fallback never reaches a recipient the user has not consented to (privacy spec §6, 06 §4.7).

## C2. Hollis finishes his thought

- Quotas, breakers and budgets are checked only at **session admission**.
- An admitted session has a bounded **grace**: no `quota` refusal for later turns within it (`GRACE_TURNS`, default 8). When the ink runs out mid-session, Hollis winds down in his own voice.
- Every tool step of an admitted turn rides a signed **turn lease** and is never re-admitted.
- A breaker level never changes a running session's model, except by escalation.
- Nothing cuts a stream that has started. Retries happen only before the first byte. A failure after the first token continues on the next chain entry inside the same response, with no `replace` frame.

## C3. Safety is never refused, never paywalled and never depends on the network

- The crisis pre-screen (L0), the crisis card and the 988 / 741741 / 911 resources are **bundled**. They work offline and sit outside every error boundary.
- Every degraded or unavailable turn surface (dozing card, letter-later, ink soft landing, relay 1027, L3) carries one plain, out-of-character 988 / 741741 line (SG-CRS-008).
- **The crisis exemption is relay-evidenced.** It is granted only on the relay's own evidence: its L0 copy, its L2 label, or a relay-set `crisisUntil`. A device label alone is metered as an ordinary turn.
- Exempt turns draw on a **separate, bounded per-install safety bucket**, never the normal bucket or the ink meter. They are never refused. When the bucket is empty they are still answered (Haiku with the crisis persona, then the authored crisis lines). L3 never switches the safety bucket off.
- The device never withholds a safety-flagged turn from the relay for dozing, quota or Letters mode (SPEC-025 SG-NET-043).

## C4. Model-agnostic

No vendor SDK, hostname or model ID appears outside an adapter folder or a config entry. Budgets come from capability descriptors. Adding a model takes one adapter folder, an `adapter.json`, a config entry and a green conformance kit. **Switching** Hollis to it is gated by evals and an eval-lock record (ADR-0010). On a persona route, a swap follows the Same Friend Pledge.

## C5. Errors are values

`Result<T, E>` crosses module boundaries, with `E` from the one taxonomy (STANDARDS §4.2, SPEC-001). Bugs are a thrown `Defect`. `try/catch` appears only at boundaries. zod validates every trust boundary.

## C6. Content never reaches logs

The logger's types make it impossible to log message text, notes, health data, names or keys. A canary test covers the app, the relay and Sentry. Telemetry is opt-in.

## C7. Complexity is declared

Every hot path states its input bound, data structure, time and space complexity, and a p95 budget on RefDevice-A (a Galaxy A16/A25-class phone with 4–6 GB RAM, ADR-0009), plus a bench ID and what happens on breach (ALGORITHMS.md).

## C8. Specs before code

The spec PR comes first (EARS requirements, properties, error table, budget), then failing tests, then code, then evals. A spec merges before, or together with, its first code PR. Safety-critical specs have a separate test author (SPEC-PROCESS §5).

## C9. Free-first, and zero spend until the founder says "ready"

- A new paid dependency, plan, build or API call needs an ADR and the founder's approval.
- Until "ready": Android emulator builds, the local Ollama model or fixture mode (ADR-0014) in place of paid LLM calls, `wrangler dev` for the relay, no store builds, no paid plans.
- Anything that needs money, a secret or a store account is queued for the founder, never worked around.

## C10. Grounded: Hollis never invents the user or medicine

(Founder requirement A, PLAN A8; SPEC-023.)
- The model never types a fact the app already holds. Ledger values are rendered from slots ("render, don't recall").
- Every claim about the user is tied to a notebook or ledger row and checked before display. A failed claim is withheld or corrected visibly in Hollis's voice, never silently.
- Health information is wellness-only. It comes only from the curated, source-cited Reference Shelf (clinician sign-off is a release gate). Dosing advice is always blocked.
- Errands report only what tools actually returned.
- Under A12: no invented claims about real people, no lyrics or script quotes, spoiler limits, no impersonation, nothing romantic.

## C11. Kind errors, and typed text is never lost

(Founder requirements B and C, PLAN A8; SPEC-025.) What users see comes from the error-copy catalogue: plain, kind language with no codes or jargon. Anything the user typed survives a crash, a kill, a drop or a failed send. Connectivity loss degrades to offline mode and the outbox, never to an error wall.

## C12. Humane by design

(PLAN A7; 07-gamification-keeping.) No streaks, decay, guilt, currency, loot boxes or variable paid rewards. Nothing is keyed to weight or dose adherence. Rings are laid by time, not per shot. Memory is never paywalled, and items the user owns stay owned. A reward contract is enforced in CI.

## C13. The user's chapters are theirs

(PLAN A12.) Slowglass is a companion for adults 18+, led by Hollis's character. Life Chapters (GLP-1 first) are optional, off by default, and scoped: a chapter's data, consents and Reference Shelf cards exist only while the user has switched it on. Switching a chapter off never deletes data silently and never changes the core companion.

---

## Review checklist (for spec critics)

| Article | Ask |
|---|---|
| C1 | Does any data leave the device? Is the recipient, purpose and retention named? Is parity shown? |
| C2 | Can anything in this spec refuse or cut a turn after admission? |
| C3 | Does the crisis path still work offline, outside error boundaries, and on every degraded surface? |
| C4 | Is any vendor or model named outside config? Are budgets read from capabilities? |
| C5 / C6 | Are failures typed values? Could any field reach a log? |
| C7 | Does every hot operation have a budget row and a bench ID? |
| C8 | Are requirements EARS with planned evidence? Who writes the tests? |
| C9 | Does anything cost money or need a secret? |
| C10 | Could the model state a user or medical fact that is not grounded? |
| C11 | What does the user see on failure, and is their text safe? |
| C12 / C13 | Does anything reward or punish by streak, weight or dose? Is chapter data scoped? |
