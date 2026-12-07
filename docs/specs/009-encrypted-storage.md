---
id: SPEC-009
title: Encrypted storage, key vault and migrations
status: draft
owner: W2
reviewers: [O, human]   # human: migrations, native dependencies
safety_critical: false
systems: [app, storage, key vault, SQL driver, config plugin]
areas: [STORE]
adrs: [ADR-0005, ADR-0009]
flags: []
contracts: [packages/core/src/ports/storage.ts, packages/core/src/ports/keyvault.ts]
supersedes: null
date: 2026-12-07
---

# SPEC-009: Encrypted storage, key vault and migrations

<!-- LITE SPEC (SPEC-PROCESS §14, M0): requirements, properties, error table and budget rows only.
     06 §6.1–§6.2 and §6.5 are normative. M0 implemented the bootstrap (packages/storage), the
     SecureStore key vault and the expo-sqlite driver, and ran them on the Android emulator (spike 2). -->

## 1. Problem

Every memory, health log and transcript lives in one database on the phone (ADR-0002). It must be encrypted at rest with a key the OS protects, open in the background while the phone is locked, never fall back to plaintext, survive OTA rollbacks, and never lose data on a failed migration or a key problem.

## 2. Goals and non-goals

- Goal: SQLCipher with a random 256-bit DEK in SecureStore, guarded against silent plaintext.
- Goal: forward-only migrations in single transactions (ADR-0005).
- Goal: backup exclusion of the live database on both platforms.
- Non-goal: the schema beyond v0 (SPEC-010), backups and escrow (SPEC-016), erase (SPEC-015).

## 3. Requirements (EARS)

- SG-STORE-001 (event) When the app first opens the database, the key vault shall create a 32-byte DEK once, stored device-only and after-first-unlock, never bound to biometrics.
- SG-STORE-002 (event) When a DEK already exists, the key vault shall return it without creating a new one.
- SG-STORE-003 (unwanted) If the stored key value is malformed, then the key vault shall report `KeyInvalidated` and never replace the key silently.
- SG-STORE-004 (unwanted) If the keychain is locked, then the key vault shall report `DeviceLocked`.
- SG-STORE-005 (ubiquitous) The SQL driver shall key the connection with the raw hex key before any other statement.
- SG-STORE-006 (unwanted) If `PRAGMA cipher_version` returns nothing after keying, then the SQL driver shall fail with `CipherUnavailable`, close the connection and write nothing.
- SG-STORE-007 (unwanted) If the key does not open the file, then the storage shall report `WrongKeyOrCorrupt` without migrating or deleting anything.
- SG-STORE-008 (unwanted) If a key of the wrong length is supplied, then the SQL driver shall refuse it before reaching SQLite.
- SG-STORE-009 (ubiquitous) The storage shall run each migration in its own transaction and roll back only that migration on failure.
- SG-STORE-010 (ubiquitous) The storage shall number migrations 1..n without gaps.
- SG-STORE-011 (event) When the database is already at the latest schema, the storage shall apply no migration.
- SG-STORE-012 (unwanted) If the database schema is newer than the build, then the storage shall not downgrade it.
- SG-STORE-013 (unwanted) If the DEK exists but the database file does not, then the storage shall treat it as a reinstall and replace the key.
- SG-STORE-014 (unwanted) If the database exists but the DEK is missing, then the app shall offer "Restore from backup" or "Start fresh" and never delete the database automatically.
- SG-STORE-015 (ubiquitous) The config plugin shall exclude the SQLite folder from iOS backup and set file protection class C.
- SG-STORE-016 (ubiquitous) The config plugin shall limit Android cloud backup and device transfer to `files/backup/`, with client-side encryption required.
- SG-STORE-017 (ubiquitous) The storage shall enable `secure_delete` database-wide and `secure-delete` on every FTS5 table.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-009/P1 | invariant | ∀ bootstrap path: no statement other than `PRAGMA key` runs before keying, and no write happens unless `cipher_version` is non-empty | SG-STORE-005, SG-STORE-006 | `apps/mobile/src/platform/sqlite/expo-sqlite-driver.test.ts` |
| SPEC-009/P2 | model-based | ∀ sequences of (open, migrate, fail, reopen): `user_version` only increases and data written before a failed migration survives | SG-STORE-009, SG-STORE-012 | W2 |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| No SQLCipher | storage / CipherUnavailable | none; fatal | `errors.storage.CipherUnavailable` (calm fatal screen, crisis line visible) | `error{storage,CipherUnavailable}` |
| Wrong key or corrupt file | storage / WrongKeyOrCorrupt | none | restore-or-start-fresh screen | `error{storage,WrongKeyOrCorrupt}` |
| Phone locked (background) | storage / DeviceLocked | retry after unlock | none (background job deferred) | `error{storage,DeviceLocked}` |
| Key missing or invalidated | storage / KeyMissing, KeyInvalidated | none | restore-or-start-fresh screen | `error{storage,…}` |
| Migration failed / schema newer than build | storage / MigrationFailed | keep old schema | `errors.storage.MigrationFailed` | `error{storage,MigrationFailed}` |
| Database busy | storage / Busy | retry ×3, jittered | none | `error{storage,Busy}` |
| Disk full | storage / DiskFull | none | `errors.storage.DiskFull` | `error{storage,DiskFull}` |

## 6. Complexity budget

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Cold open (key fetch + `PRAGMA key` + guard + version check) | app start, background task | 1 DB | O(1) | O(1) | ≤ 150 ms on RefDevice-A (UNVERIFIED; spike 2 open time not measured) | BENCH-STORE-OPEN | profile SecureStore read; ADR trigger |
| Migration v0 | first run | ~20 tables | O(tables) | O(1) | ≤ 300 ms (UNVERIFIED) | BENCH-STORE-MIGRATE | — |

## 7. Open questions and UNVERIFIED items

- **SG-STORE-012 vs OTA rollback:** the M0 bootstrap refuses a newer schema, which avoids corruption but would lock a user out after an OTA rollback. ADR-0005 proposes `min_compatible_version` so additive migrations stay openable (W2-S1).
- Wrong-key and missing-cipher paths are unit-tested only; running them on the emulator needs a dev-only "bad key" action (W2-S1).
- Spike 8 (Android backup folder empty before consent, `bmgr backupnow`) has not run.
- There is no generic storage code; unknown SQLite errors currently map to `Constraint` (proposal in SPEC-001 §7).
- Android OpenSSL residual risk: founder acceptance pending (ADR-0009).
