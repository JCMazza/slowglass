---
id: SPEC-035
title: Notebook you can see and edit (Amend, Press, Strike, Forget, reading answers)
status: draft
owner: W4
reviewers: [O, human]
safety_critical: false
systems: [app, Notebook]
areas: [MEM]
adrs: []
flags: []
contracts: [AppDeps.tombstoneHasher (app-local seam), KeyName 'memory.tombstone' (proposed to O)]
supersedes: null
---

# SPEC-035: Notebook you can see and edit

<!-- Prompt 7 step 9 ("the notebook: what the character remembers about you, visible and editable"), Slowglass's
     own version. Fast mode, 2026-12-09. Copy is a draft for the staff writer (hollis-voice). Builds on SPEC-030
     SG-MEM-001..003 (read only) and the memory-contracts lifecycle (06 §6.3-6.4, ALGORITHMS H15). -->

## 1. Problem

The Notebook shows what Hollis keeps about the person but they cannot change it. Memory the user owns must
be editable: correct a wrong note, keep an important one to hand, cross out a wrong one, or forget one for
good so it is never learned again. The onboarding reading answers (SPEC-031) also live on the phone and
should be visible where the rest of Hollis's notes are.

## 2. Goals and non-goals

- Goal: Amend, Press/Unpress, Strike and Forget on current Field Notes, each one transaction on schema v4.
- Goal: Strike and Forget write content-free tombstones (keyed HMAC) so the fact is never re-learned.
- Goal: the reading answers, read only; an empty state in Hollis's voice.
- Non-goal: Topic wipe, search, "Why that?" receipts, the Learn path and write gate (H22), embeddings,
  backup snapshot after Forget (no backup scheduler exists yet), episode re-summary (no episode table yet).
- Non-goal: editing the reading answers (owned by onboarding, SPEC-031).

## 3. Requirements (EARS)

- SG-MEM-020 (ubiquitous) The Notebook shall list pressed current notes before other current notes, each group newest first.
- SG-MEM-021 (event) When the person saves an amended note, the app shall in one transaction supersede the current version and insert a version in the same lineage with the new text, `ink`, `user_locked = 1` and provenance `typed`.
- SG-MEM-022 (unwanted) If the amended text is empty after trimming or longer than 200 characters, then the Notebook shall keep the editor open with the typed text and write nothing.
- SG-MEM-023 (event) When the person presses or unpresses a note, the app shall set `pressed` on its current version only.
- SG-MEM-024 (event) When the person confirms Strike, the app shall in one transaction mark every version of the lineage `struck` and insert one strike tombstone per distinct canonical fact.
- SG-MEM-025 (event) When the person confirms Forget, the app shall in one transaction delete every version of the lineage, null `payload_json` of audit rows naming those versions and insert one forget tombstone per distinct canonical fact, then checkpoint the WAL.
- SG-MEM-026 (ubiquitous) A tombstone shall hold only a 32-byte HMAC-SHA256 of the canonical fact under the device-only key K_t, its scope and its reason.
- SG-MEM-027 (ubiquitous) The app shall report a fact as tombstoned when its canonical form matches a struck or forgotten fact.
- SG-MEM-028 (state) While no tombstone hasher is wired, the Notebook shall not offer Strike or Forget.
- SG-MEM-029 (optional) Where reading answers are stored, the Notebook shall show them read only, in question order, dropping unknown ids.
- SG-MEM-030 (unwanted) If a notebook write does not finish, then the Notebook shall show a plain line with no code that says nothing moved, keep the typed text, and run no second action until the first and its reload are done.
- SG-MEM-031 (state) While there are no notes, no crossed-out notes and no reading answers, the Notebook shall show Hollis's empty-state line.
- SG-MEM-032 (ubiquitous) The Notebook shall list crossed-out notes in their own section, struck through, with Forget as their only action.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| P1 | invariant | ∀ forgotten lineage L: no column of any table contains L's text afterwards, and FTS finds none of it | SG-MEM-025 | `data/notebook-actions.test.ts` |
| P2 | model-based | ∀ sequences of amends over lineages: each lineage has exactly one active, not superseded version | SG-MEM-021 | `data/notebook-actions.test.ts` |
| P3 | invariant | canonical(spo) is invariant under case, NFKC and whitespace changes, so a re-phrased spacing can't dodge a tombstone | SG-MEM-027 | `data/notebook-actions.test.ts` |

## 5. Acceptance criteria

| # | Given | When | Then | Proven by |
|---|---|---|---|---|
| A1 | a pasted pencil note | Amend, type, Save in ink | the card shows the new text, "In ink · from something you wrote" | RNTL |
| A2 | an empty amendment | Save | "Write something, or strike the note instead."; editor open; DB unchanged | RNTL |
| A3 | two notes | Press the older | it moves to Pressed; Unpress moves it back | RNTL |
| A4 | a note, hasher wired | Strike → Strike it | asked first; note moves to Crossed out with Forget only; strike tombstone | RNTL + unit |
| A5 | a note, hasher wired | Forget → Forget it | asked first; gone from the list and every table; forget tombstone | RNTL + unit |
| A6 | no hasher wired | open the Notebook | Amend and Press only | RNTL |
| A7 | `setting['reading']` | open the Notebook | lines in question order, no buttons | RNTL |
| A8 | DB busy | Save an amendment | plain problem line, typed words stay, DB unchanged | RNTL |
| A9 | an action under way | look at other cards | every control waits until the reload lands | RNTL |
| A10 | the note went meanwhile | Press | "That note has already gone from the notebook."; list reloads | RNTL |

## 6. Design

### 6.1 Contracts and ports

No frozen contract changes in this PR. App-local seam in `shared/lib/deps.tsx` (W4):

```ts
readonly tombstoneHasher?: (canonical: string) => AsyncResult<Uint8Array, StorageError>;
```

Proposed to O (frozen files; not in this PR):

```ts
// packages/core/src/ports/keyvault.ts
export type KeyName = 'db.dek' | 'backup.bk' | 'relay.install-key' | 'memory.tombstone';
// apps/mobile/src/composition/container.ts (createContainer)
import { createHmac } from 'react-native-quick-crypto';
import { createTombstoneHasher } from '../features/notebook/index';
tombstoneHasher: createTombstoneHasher({
  key: () => p.vault.getOrCreate('memory.tombstone'),
  hmacSha256: (k, d) => new Uint8Array(createHmac('sha256', k).update(d).digest()),
}),
```

K_t must also be wrapped into Keepsakes (SPEC-016) so restored tombstones still match; that is W2's backup work.

### 6.2 State machine (one card)

| State | Event | Guard | Next state | Side effect |
|---|---|---|---|---|
| idle | Amend | — | amend | — |
| amend | Save | text valid | idle | amendNote |
| amend | Save | text invalid | amend | show problem |
| amend | Save | write fails | amend | problem line; text kept |
| idle | Strike / Forget | hasher wired | confirm | — |
| confirm | yes | — | (card leaves or moves) | strikeNote / forgetNote |
| confirm | Keep it | — | idle | — |

### 6.3 Sequence

All on device: read lineage + compute HMAC keys (outside the transaction, the key read may wait on the
keystore) → one transaction (writes) → for Forget, `PRAGMA wal_checkpoint(TRUNCATE)` → reload the lists.

### 6.4 Data structures and algorithms

| Structure | Operation | Time | Space | n-bound | Why this one |
|---|---|---|---|---|---|
| `fn_lineage` index | lineage lookup | O(log N + v) | O(v) | v ≤ 10 | existing v4 index |
| `tomb_key` unique index | tombstone upsert / check | O(log T) | O(1) | T ≤ 10k | existing v4 index; the write gate's in-memory Set arrives with H22 |
| `Set<string>` of canonical facts | dedupe per lineage | O(v) | O(v) | v ≤ 10 | one tombstone per distinct fact |

## 7. Complexity budget (RefDevice-A, p95)

| Operation | Runs when | Input bound | Time | Space | p95 budget | Resident memory | Bench ID | On breach |
|---|---|---|---|---|---|---|---|---|
| Forget | on confirm | v ≤ 10 | O(v·log N) | O(v) | ≤ 250 ms incl. checkpoint (UNVERIFIED) | < 10 KB | BENCH-MEM-FORGET (to add) | UI is already optimistic-free; show the outcome line on completion |
| Amend / Press / Strike | on tap | v ≤ 10 | O(v·log N) | O(v) | ≤ 30 ms (UNVERIFIED) | < 10 KB | — | — |

## 8. Placement and parity (local vs cloud)

| Data flow / computation | Runs on | Why | Parity evidence | DataRecipient + consent purpose + retention |
|---|---|---|---|---|
| all notebook reads and writes | device | local-first | n/a | n/a (on device) |

## 9. Privacy

| Field / artefact | Class | Stored where | In backup? | Reached by "forget" / "erase everything"? | Retention |
|---|---|---|---|---|---|
| amended note text | P2 | `field_note` (encrypted DB) | yes | yes / yes | until struck or forgotten |
| tombstone | P0 (keyed hash) | `tombstone` | yes | no (by design) / yes | for the life of the notebook |

- Logs: only `error{kind,code}` via the existing logger; never note text.
- Notification, widget or URL exposure: none.

## 10. Model-agnostic seam

- Ports read: `SqlDriver`, `Clock`. No model calls. Eval suites affected: none.
- Confirmation: this spec names no vendor model. ☑

## 11. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| DB busy / constraint | storage / Busy, Constraint | person taps again | `writeProblem` line | `error{kind,code}` |
| note already gone | domain / NoteNotFound | reload | `writeProblem` line | `error{kind,code}` |
| keystore locked | storage / DeviceLocked | person taps again | `writeProblem` line; nothing written | `error{kind,code}` |

## 12. Safety and humane limits

- Crisis path: untouched; the crisis line sits above every route outside the error boundaries.
- Nothing here cuts a reply. No counts, streaks or rewards.

## 13. Gamification hook

- none

## 14. Rollout and kill switch

- Strike/Forget stay hidden until O wires `tombstoneHasher` (SG-MEM-028). No migration: schema v4 already has every column.

## 15. Tasks

### Wave 1
- [x] Failing tests for SG-MEM-020..032, P1, P2, P3
- [x] Implementation
- [ ] O: KeyName + composition-root wiring (§6.1)
- [ ] W2: wrap K_t into Keepsakes; BENCH-MEM-FORGET; scrub `turn_context` receipts when that writer lands

## 16. Open questions and UNVERIFIED items

- Press only reorders the Notebook today. The contract says pressed notes are always packed into Hollis's
  context; that lands with W3 packing. The copy says only what is true now ("sit at the top").
- A tombstone blocks the exact normalised fact. Paraphrases need the 48-byte sketch (H15) and the write gate
  (H22); until then the copy makes no "never learned again" promise.
- Screen-reader button names are the in-world verbs (Amend, Press, Strike, Forget) with plain hints; the
  staff writer may prefer plain names ("Edit", "Pin", "Cross out").
- Receipts in `turn_context` reference note ids only (no text); nothing writes them yet. When they land,
  Forget must scrub them too (memory invariant 5).
- Amend drafts are kept in the field while the screen is open; they are not persisted across an app kill.

## 17. Review log

| Date | Reviewer | Outcome | Notes |
|---|---|---|---|
| 2026-12-09 | W4 (author) | draft | fast mode |
