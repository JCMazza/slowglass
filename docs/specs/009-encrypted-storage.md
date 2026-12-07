---
id: SPEC-009
title: Encrypted storage, key vault and migrations
status: draft
owner: W2
reviewers: [O, human]   # human: migrations (SG-STORE-022..026), native dependencies
safety_critical: false
systems: [app, storage, key vault, SQL driver, DB files, config plugin]
areas: [STORE]
adrs: [ADR-0005, ADR-0009]
flags: []
contracts: [packages/core/src/ports/storage.ts, packages/core/src/ports/keyvault.ts, packages/storage/src/db-files.ts]
supersedes: null
date: 2026-12-07
---

# SPEC-009: Encrypted storage, key vault and migrations

<!-- LITE SPEC (SPEC-PROCESS §14). Requirements, properties, error table and budget rows only.
     06 §6.1–§6.2 and §6.5 are normative. M0 built the bootstrap (packages/storage), the SecureStore key
     vault and the expo-sqlite driver, and ran them on the Android emulator (spike 2).
     W2-S1 adds schema v0, the migration runner, min_compatible_version, the key/file decision table,
     start-fresh and the dev storage drill. -->

## 1. Problem

Every memory, health log and transcript lives in one database on the phone (ADR-0002). It must:

- be encrypted at rest with a key the OS protects;
- open in the background while the phone is locked;
- never fall back to plaintext;
- survive OTA rollbacks;
- never lose data on a failed migration or a key problem.

## 2. Goals and non-goals

- Goal: SQLCipher with a random 256-bit DEK in SecureStore, guarded against silent plaintext.
- Goal: forward-only migrations, each in a single transaction (ADR-0005), and an older build that can still open a newer but compatible database.
- Goal: the live database is excluded from OS backup on both platforms.
- Goal: schema v0 holds the core tables, so later tables (chapters, taste, embeddings) can be added without changing these.
- Non-goal: repositories and queries over these tables (W2-S2, SPEC-010).
- Non-goal: backups (SPEC-016 covers key escrow).
- Non-goal: erase (SPEC-015).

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
- SG-STORE-012 (unwanted) If the database schema is newer than the build and its `min_compatible_version` is above the build's latest version or unreadable, then the storage shall refuse to open it as too new and never downgrade it.
- SG-STORE-013 (unwanted) If the DEK exists (or is malformed) but the database file does not, then the storage shall set aside any stray `-wal`/`-shm` files, replace the key and report the open as a reinstall.
- SG-STORE-014 (unwanted) If the database file exists but the DEK is missing, then the storage shall report `KeyMissing`, create no key and leave the file untouched, so the app can offer "Restore from backup" or "Start a new notebook".
- SG-STORE-015 (ubiquitous) The config plugin shall exclude the SQLite folder from iOS backup and set file protection class C.
- SG-STORE-016 (ubiquitous) The config plugin shall limit Android cloud backup and device transfer to `files/backup/`, with client-side encryption required.
- SG-STORE-017 (ubiquitous) The storage shall enable `secure_delete` database-wide and `secure-delete` on every FTS5 table.
- SG-STORE-018 (state) While the database schema is newer than the build and its `min_compatible_version` is at or below the build's latest version, the storage shall open it without migrating and report it as newer than the build.
- SG-STORE-019 (unwanted) If no file probe is wired and the DEK is absent, then the storage shall open with a trial key and, when that key does not open an existing file, delete the trial key and report `KeyMissing`.
- SG-STORE-020 (event) When the user confirms "Start a new notebook", the storage shall rename the old database files aside (never delete them) before it replaces the key, and leave the key alone if the rename fails. It shall first re-read the key store: if the DEK is readable it shall open the existing notebook instead, and if the key store fails for any reason other than an invalidated key or the key's state no longer matches the one the user confirmed for, it shall report the current state and move nothing.
- SG-STORE-021 (unwanted) If the key store fails for a reason it does not recognise, then the key vault shall report a code other than `KeyMissing` and the storage shall create no key.
- SG-STORE-022 (ubiquitous) The storage shall write `meta.min_compatible_version` and `PRAGMA user_version` in the same transaction as the migration they describe.
- SG-STORE-023 (ubiquitous) The storage shall treat a shipped migration as immutable, with each one's checksum pinned in a test.
- SG-STORE-024 (unwanted) If a migration contains a statement that is not additive, then the storage shall refuse the journal unless that migration raises `min_compatible_version` to its own version.
- SG-STORE-025 (ubiquitous) The storage shall create the schema v0 tables in §4.1 as STRICT tables that pass `PRAGMA foreign_key_check`.
- SG-STORE-026 (unwanted) If a migration declares a foreign key without an `ON DELETE` action, then the storage shall refuse the journal.
- SG-STORE-027 (optional) Where the build is a dev build, the app shall offer a storage drill that uses its own database file and key slots and never the real DEK.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-009/P1 | invariant | ∀ bootstrap path: no statement other than `PRAGMA key` runs before keying, and no write happens unless `cipher_version` is non-empty | SG-STORE-005, SG-STORE-006 | `apps/mobile/src/platform/sqlite/expo-sqlite-driver.test.ts` |
| SPEC-009/P2 | model-based | ∀ sequences of (open, migrate, fail, reopen, older build): `user_version` never decreases and data written before a failed migration survives | SG-STORE-009, SG-STORE-012 | `packages/storage/src/plans.test.ts` |
| SPEC-009/P3 | invariant | ∀ (key read, file presence): the key plan never creates a key over an existing file, and never creates one after a key-store failure | SG-STORE-014, SG-STORE-021 | `packages/storage/src/plans.test.ts` |

### 4.1 Schema v0 (journal versions 1–5)

All tables are STRICT. Every foreign key declares `ON DELETE`.

| v | Migration | Tables |
|---|---|---|
| 1 | meta | `meta` (key_version, created_by, min_compatible_version) |
| 2 | settings and privacy | `setting`, plus `consent_event` and the privacy side tables (`privacy_state`, `crisis_tally`, `disclosure_daily`, `report_receipt`) taken verbatim from `@slowglass/contracts/privacy` |
| 3 | transcript | `session`, `message`, `turn_context`, `outbox` (H12 and SPEC-025 §6.1 columns), `outbox_lane`, `draft` |
| 4 | notebook | `entity`, `entity_alias`, `field_note` (provenance, ink, bitemporal, lineage), `fts_note` (external content, secure-delete), `tombstone`, `audit_log` |
| 5 | extension | `domain_event`, `ext_state` |

Chapter migrations (SPEC-027 `ch_<id>_*`), taste tables, `field_note.chapter_bit` and embeddings come later. They are appended to the same linear journal as additive steps.

Authoring rules (in `packages/storage/src/migrations/types.ts`, enforced by tests):

- Additive means CREATE TABLE, INDEX, VIRTUAL TABLE or TRIGGER; ADD COLUMN with NULL or a DEFAULT; and INSERT.
- Extensible enums are not CHECKed.

### 4.2 Key and file decision table (`planKey`)

| Key \ file | exists | absent | no probe wired |
|---|---|---|---|
| present | open | reinstall: set strays aside, new key | open |
| absent | refuse `KeyMissing` | first run: create key | create a trial key, then verify (SG-STORE-019) |
| malformed | refuse `KeyInvalidated` | reinstall | refuse `KeyInvalidated` |
| key store failed | refuse with that error | refuse with that error | refuse with that error |

Schema gate (`planSchema`):

| Condition | Plan |
|---|---|
| V < latest | migrate |
| V = latest | current |
| V > latest and min_compatible ≤ latest | open as newer-compatible |
| any other case | refuse as too new |

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| No SQLCipher | storage / CipherUnavailable | none; fatal | `errors.storage.CipherUnavailable` (calm fatal screen, crisis line visible) | `error{storage,CipherUnavailable}` |
| Wrong key or corrupt file | storage / WrongKeyOrCorrupt | none | STO-03 | `error{storage,WrongKeyOrCorrupt}` |
| Phone locked (background) | storage / DeviceLocked | retry after unlock | none (background job deferred) | `error{storage,DeviceLocked}` |
| Key missing or invalidated, file present | storage / KeyMissing, KeyInvalidated | none | STO-02 (restore, or start a new notebook with the old file set aside) | `error{storage,…}` |
| Migration failed | storage / MigrationFailed (from < to) | keep old schema | STO-04 | `error{storage,MigrationFailed}` |
| Schema too new for this build | storage / MigrationFailed with from > to (`isSchemaTooNew`) until `SchemaTooNew` exists | none; update the app | STO-04 for now (proposed copy: "This notebook needs a newer version of Slowglass") | `error{storage,MigrationFailed}` |
| Unknown SQLite or file failure | storage / Constraint (interim, `UNKNOWN_SQLITE_INTERIM`) until `storage/Unknown` exists | none | generic | `error{storage,Constraint}` |
| Unknown key-store failure | storage / DeviceLocked (interim, `UNKNOWN_KEYSTORE_INTERIM`) | retry on next open | none; never STO-02 | `error{storage,DeviceLocked}` |
| Database busy | storage / Busy | retry ×3, jittered | none | `error{storage,Busy}` |
| Disk full | storage / DiskFull | none | `errors.storage.DiskFull` | `error{storage,DiskFull}` |

## 6. Complexity budget

Data structures:

- The migration journal is a readonly array in which index i holds version i+1, so finding the pending migrations is a slice.
- `planKey` is a total switch over 4 × 3 cases.
- `planSchema` is three comparisons.
- `checkJournal` scans every statement once, using anchored regexes.

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| Cold open (key fetch + `PRAGMA key` + guard + version check) | app start, background task | 1 DB | O(1) | O(1) | ≤ 150 ms on RefDevice-A (UNVERIFIED) | BENCH-STORE-OPEN | profile SecureStore read; ADR trigger |
| `checkJournal` | every open | m migrations, s statements (v0: 5, ~70) | O(total statement bytes) | O(m) | ≤ 2 ms (UNVERIFIED) | — | move to a build-time test only |
| `planKey` / `planSchema` | every open | constant | O(1) | O(1) | — | — | — |
| Migrations v0 (1→5) | first run | 20 tables, ~70 statements | O(statements) | O(1) | ≤ 300 ms (UNVERIFIED) | BENCH-STORE-MIGRATE | — |
| Set aside (start fresh / reinstall) | user-confirmed, rare | 3 files | O(1) renames | O(1) | — | — | — |

## 7. Open questions and UNVERIFIED items

- **Resolved (W2-S1):**
  - `min_compatible_version` fixes the OTA-rollback lockout (SG-STORE-018).
  - The decision table makes the key and file cases explicit (SG-STORE-013/014/019).
  - Unknown key-store failures no longer show "start fresh" (SG-STORE-021).
- **Needs O (frozen):**
  - Add `storage/Unknown` and `SchemaTooNew` codes with catalogue copy.
  - Move `DbFiles` into core ports.
  - Wire `files: createDbFiles(systemClock)` in the composition root. Without it, bootstrap uses the SG-STORE-019 fallback, which cannot detect a reinstall.
  - Add a dev-gallery button for `runStorageDrill` (SG-STORE-027).
- Real-SQLCipher evidence comes from the on-device drill, not CI. A Node SQLCipher build would need a frozen-config change.
  - Drill: `runStorageDrill` on `slowglass_api35`, debug build, 2026-12-07.
  - All 10 steps PASS: first run (v5, +5); warm start (+0); FTS `secure-delete` on; OTA rollback (a v3 journal opens v5 as newer); too new (refused, 100→5); bad key (`WrongKeyOrCorrupt`); key missing (`KeyMissing`, no key created); start fresh (old file set aside, new DB); reinstall (reported as reinstall); malformed key (`KeyInvalidated`).
  - Afterwards the drill files were gone and `slowglass.db` was untouched.
- Spike 8 (Android backup folder empty before consent, `bmgr backupnow`) has not run.
- Android OpenSSL residual risk: founder acceptance pending (ADR-0009).
- Migrations need human review before merge (reviewers).
