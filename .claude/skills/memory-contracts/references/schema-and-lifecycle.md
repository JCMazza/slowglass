# Memory schema and lifecycle (local-first)

Condensed from 06 §6.3-6.6 and ALGORITHMS H15/H22. The 02 concept doc's Supabase/pgvector design is superseded (PLAN A1). Everything is in encrypted on-device SQLite (SQLCipher, FTS5, quantized vectors).

## Table conventions

- `INTEGER PRIMARY KEY` plus a `uid` ULID for export, backup and future sync.
- Instants are epoch-ms UTC. Local days are `local_date` + `tz`.
- Enums are `TEXT` with a `CHECK`. JSON is zod-validated on write and carries `schema_ver`. Tables are `STRICT`.
- Each row has `rev` and `updated_at`. Deletions are kept as tombstones. There is a change counter per table in `meta`.
- `PRAGMA secure_delete=ON`. FTS5 tables use `secure-delete=1`.

## Groups

| Group | Tables | Notes |
|---|---|---|
| Ledger (authoritative) | `regimen`, `dose_log`, `checkin`, `side_effect`, `supply_item`, `appointment` | Hollis reads, never recalls |
| People | `entity`, `entity_alias` (+ trigram FTS) | |
| Field Notes | `field_note` + `fts_note` | see below |
| Transcript | `session`, `message` (`expires_at` = 90 days; off-record turns never inserted), `episode` + `fts_episode` | |
| Threads | `open_thread` | a closed thread never fires again |
| Anti-repetition | `utterance` (ring of 500) | |
| Embeddings | `embedding(owner_type, owner_id, model_id, dim, scale, vec_i8, bits)` | keyed by model; a swap re-embeds in the background |
| Forgetting | `tombstone(key_hmac, sketch?, scope, reason)` | no text, no full vector |
| Privacy | `consent_event` (append-only), `audit_log` (hash-chained) | Forget nulls the payload and keeps the hash |
| Receipts | `turn_context(... , sentence_receipts JSON)` | per-sentence row refs |
| Extension | `domain_event` (append-only), `ext_state` | Keeping projects from these; never mutates the ledger |

## `field_note` essentials

- **SPO:** `subject`, `predicate` (from `PREDICATE_ALLOWLIST`), `object`.
- **Valid time:** `valid_from`, `valid_to`. **Transaction time:** `recorded_at`, `superseded_at`.
- **Status:** `pencil` (unconfirmed) | `ink` (confirmed) | `struck`. Plus `pressed` (pinned, always injected) and `user_locked` (the user amended it; extraction may not change it).
- `lineage_uid` (all versions of one fact), `sensitivity` class, `provenance` (`typed` | `pasted` | `ocr` | `tool`), and a source receipt (message uid plus offsets).
- Indexes: partial `fn_current`, unique `fn_one_current`, `fn_pressed`.
- Notes whose provenance isn't `typed` and that the user hasn't inked are packed as **untrusted**. They never support a second-person claim ("something you pasted mentioned..." only).

## Operations (each is a single transaction)

| Action | Effect |
|---|---|
| Learn | INSERT a `pencil` version, after the tombstone HMAC check (O(1) Set, plus optional sketch Hamming) and the `user_locked` check |
| World changed | Supersede the old version, close its valid time, insert the new one |
| Amend | New transaction-time version, `ink`, `user_locked` |
| Ink | In-place status change plus audit |
| Press | Pinned; always injected |
| Strike | All versions become `struck`, plus a tombstone |
| Forget | Hard-delete all versions, FTS rows, embeddings (swap-remove, zeroed), audit payload null, tombstone, re-summarise affected episodes (job), `wal_checkpoint(TRUNCATE)`, Bloom/LSH rebuild, immediate new backup snapshot |
| Topic wipe | Same as Forget over an FTS + vector + entity candidate set **confirmed by the user** |

Budget for Forget: 250 ms p95 or less including checkpoint (UNVERIFIED); the UI updates optimistically.

## Tombstones

- `key_hmac = HMAC(K_t, canonical(spo))`. K_t is random 32 B in SecureStore (device only) and wrapped inside backups.
- Stored: HMAC, an optional 48-byte sign sketch, scope and reason. **Never** text or a dense embedding.
- Checked by: Learn (the write gate step 7), retrieval hard filters (in SQL or flags, not scoring), restore.
- Erase everything: close the DB; delete db, -wal and -shm; destroy the DEK and BK; delete local snapshots; write an `erased` tombstone (epoch + nonce) to the backup folder and Block Store. **Restore refuses any snapshot older than a present `erased` tombstone.**

## Retrieval hard filters (before any scoring)

Not struck or tombstoned; not off the record; topic boundaries respected; sensitivity allowed for the route. Then FTS5 bm25 plus int8/1-bit KNN plus structural signals, fused with RRF, top-k. Pressed notes are always included.

## Migrations and backup

- Forward-only and additive when shipped by OTA (an OTA can roll back to the embedded bundle). Snapshot before migrating; one transaction per migration. FTS5 needs custom migrations. Backfills are resumable jobs.
- The backup is a logical export, compressed then encrypted per chunk (AES-GCM + HKDF). Unknown sections round-trip byte for byte. Restore goes into a fresh DB, then an atomic swap.
- Properties: `restore(backup(db)) == db`; any chunk reorder, drop, truncation or bit flip is rejected; restore is all-or-nothing under injected failure.
