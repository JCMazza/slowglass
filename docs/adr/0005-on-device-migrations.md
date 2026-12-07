# ADR-0005: On-device schema migrations are forward-only and OTA-safe

- Status: accepted (M0, 2026-12-07)
- Deciders: O, W2
- Related: 06 §6.5, SPEC-009, `packages/storage`

## Context and Problem Statement

Every user's database lives on their phone, so we cannot run a migration once on a server and check it. An EAS Update (OTA) can ship new JavaScript, and Expo can roll it back to the embedded bundle. Old code then opens a database that new code already migrated. A failed migration must never lose data.

## Considered Options

1. Up/down migrations, run at launch.
2. **Forward-only migrations that are additive when shipped by OTA; destructive steps one store release later; snapshot first; one transaction per migration.**

## Decision Outcome

Chosen option 2.

- Migrations only move forward. A migration shipped by OTA may only add tables, columns or indexes, so a rolled-back bundle still works against the newer schema.
- Destructive steps (drops, renames, type changes) ship one store release after the code that stopped using the old shape.
- Before migrating, the app takes a local snapshot. Each migration runs in one transaction; on failure the app reports `StorageError/MigrationFailed`, keeps the old schema and never deletes data.
- Backfills (re-embedding, FTS rebuilds) are resumable jobs, not migrations.
- `PRAGMA user_version` is the schema version marker (M0 bootstrap). FTS5 tables use custom SQL migrations.
- Bootstrap order (M0, `packages/storage`): DEK from SecureStore → `PRAGMA key` → `cipher_version` guard → key check → migrations.
- **Open item for W2-S1:** the M0 bootstrap refuses a database whose version is newer than the build (`MigrationFailed`, fail-closed). That never corrupts data, but after an OTA rollback it would lock the user out, which defeats the point of additive migrations. W2 should record a `min_compatible_version` with each migration and open any newer database whose `min_compatible_version` the running build satisfies, refusing only a truly incompatible one.

### Consequences

- Good: an OTA rollback cannot corrupt the database (and, once the open item lands, cannot lock the user out).
- Bad: schema clean-ups take two releases.

### Confirmation

- `packages/storage` bootstrap tests (Vitest) cover first run, warm start ("applied 0"), a failing migration rolling back only its own transaction, a newer-than-build database and gap-free numbering.
- W2 adds CI tests that migrate fixture databases from every shipped schema version, in Node.
- M0 evidence: on the Android emulator, first run "applied 1", warm start "applied 0" (`docs/spikes/m0-android-dev-build.md`).
