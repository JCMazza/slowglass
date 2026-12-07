---
name: memory-contracts
description: The invariants for Slowglass memory, which are local-first, encrypted and user-visible. It covers the ledger ("render, don't recall"), bitemporal Field Notes and their lifecycle (pencil, ink, press, strike, forget, topic wipe), tombstones that block re-learning, the memory write gate, and SPEC-023 grounding handles and slots that tie every claim to a row. Use it whenever you work on `packages/memory`, `packages/storage`, `packages/backup-core`, `packages/companion-brain` (packing, guard, extraction), notebook data or UI, retrieval, receipts ("Why that?"), export, erase or backup. Use it too when a prompt, eval or feature needs Hollis to remember or cite something about the user. It is the main skill for W2 and W3.
---

# Memory contracts

Memory is data the user owns and can see. Hollis **never invents user facts**. Every claim about her is tied to a row, checked on the device before display, and checked again after the reply. Memory is never paywalled, and off-the-record turns never write anything.

Normative sources (read the section you're touching before coding):
- 06 §6.3-6.6 (`docs/research/06-local-first-architecture.md`): schema groups, single-transaction operations, migrations, backup.
- `docs/specs/guardrails-and-grounding.md` (SPEC-023, safety-critical): handles, slots, the guard and the memory write gate.
- `docs/engineering/ALGORITHMS.md` H5 (retrieval), H15 (forget and tombstones), H22 (write gate).
- Specs SPEC-010 (schema), SPEC-011 (retrieval), SPEC-015 (forget and erase, safety-critical), SPEC-016 (backup crypto, safety-critical).

## The ten invariants

1. **Render, don't recall.** Ledger rows (`regimen`, `dose_log`, `checkin`, `side_effect`, `supply_item`, `appointment`) are authoritative. A ledger value reaches the screen only as a slot `⟦<handle>.<field>⟧` with the field in `SLOT_FIELDS`, rendered from the row by the locale formatter. **Weight is not a slot field.**
2. **Field Notes are bitemporal subject-predicate-object facts.** Valid time is `valid_from`/`valid_to`; transaction time is `recorded_at`/`superseded_at`. A changed fact closes the old version and inserts a new one. Never overwrite in place (except the ink status change).
3. **Every state change is one transaction** (Learn, World changed, Amend, Ink, Press, Strike, Forget, Topic wipe). See `references/schema-and-lifecycle.md`.
4. **Tombstones block re-learning and are content-free:** a keyed HMAC of the normalised SPO (key in the vault), an optional 48-byte sketch, scope and reason. **No text and no full vector,** because embeddings are partly invertible. Checked in O(1) against an in-memory `Set` before every Learn and as a hard filter in retrieval.
5. **Forget means everywhere:** all versions, FTS rows (`secure-delete=1`), embeddings (swap-remove, zeroed), caches and receipts, the audit payload nulled (the hash stays), affected episodes re-summarised, a WAL checkpoint, and a new backup snapshot. A deletion-coverage test enumerates every table that references the note.
6. **The write gate runs before any extracted note is stored** (in order): zod parse; author is the user; the evidence quote is an exact NFKC substring at the stated offsets; outside suspect ranges; predicate in `PREDICATE_ALLOWLIST`; the object isn't an instruction, role word, URL or dosing pattern; tombstone check. Ink requires `provenance = typed` and confidence at or above `cfg.mem.inkConfidence`; anything else stays in pencil. Rejections are silent and counted as `guard.memgate{reason}`.
7. **Handles are turn-scoped:** `<kind><n><salt>`, with kind in `n l t e p c r m` (note, ledger, thread, episode, pattern, card, tool result, current-session user message), n in canonical render order, and a 2-character salt drawn per turn from the `Random` port. A sentence citing an unknown or foreign-salt handle is withheld.
8. **Stored history is inert:** replayed assistant history rewrites markers to `{row:<table>/<id>}`, which the marker parser never accepts as a handle. Handles, slots and fences never reach display text, copy, export, speech or storage as display text.
9. **Receipts are exact:** each released sentence's row references go to `turn_context.sentence_receipts` in the same transaction as the checkpoint write. "Why that?" shows those rows, or "a note you've since struck".
10. **Content-free everywhere else:** logs, metrics, crash reports and notifications carry IDs, counts and literal enums only. Never note text, quotes, handles' row ids or message text (STANDARDS §8).

## Ownership and frozen interfaces

- **W2:** `packages/{storage,memory,backup-core}`, platform sqlite, secure-store, key-escrow, embedder, backup targets, and notebook data repos.
- **W3:** `packages/companion-brain` (packing, PromptProfiles, Guard in `src/guard/`), `packages/persona-artifacts`.
- **O (frozen):** `packages/contracts/**` (`Handle`, `HandleKind`, `SLOT_FIELDS`, `PREDICATE_ALLOWLIST`, guard and shelf types), `packages/core/src/{result.ts,errors/**,ports/**}`. **Propose diffs; don't edit them.**
- Migrations need human review. They are forward-only and additive when shipped by OTA; destructive steps ship one store release later.

## Before you merge memory or grounding code

- [ ] Each requirement ID you claim has a test whose title cites it (`test('SG-MEM-002 SPEC-011/P1 tombstoned facts are never returned', ...)`).
- [ ] Property tests: result ∩ (tombstoned ∪ excluded) = ∅ for random stores and masks; a forgotten fact is never returned or re-learned; handles(s) ⊆ packed(turn) for every displayed sentence; replayed history yields no valid handle; slot render round-trips.
- [ ] Deletion coverage passes after any schema change that references `field_note_id`.
- [ ] Hot paths carry `@complexity` and `@bounds` plus a bench (use the `spec-first` skill for budgets).
- [ ] No P2 data in any log call. No vendor SDK outside its adapter.
- [ ] Safety-critical specs (015, 016, 023): the tests were written by a different session than the implementer.

## Reference files

- `references/schema-and-lifecycle.md`: table groups, Field Note columns and statuses, the operations table, tombstone and erase rules, backup and restore guards.
- `references/grounding-handles.md`: handle grammar, `SLOT_FIELDS`, the guard rules that cite memory, examples of withheld and released sentences, and the related properties.
