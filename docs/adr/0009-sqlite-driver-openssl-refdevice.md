# ADR-0009: SQLite driver, Android OpenSSL risk and RefDevice-A

- Status: accepted for the driver and RefDevice-A (M0, 2026-12-07). **The OpenSSL risk acceptance is pending the founder** (06 §12 item 7).
- Deciders: O, W2; founder for the risk acceptance
- Related: 06 §6.1–§6.2, ALGORITHMS.md (RefDevice-A), SPEC-009, spike 2

## Context and Problem Statement

All user data lives in one encrypted SQLite database on the phone (ADR-0002). We need SQLCipher encryption, FTS5 and a driver that works with Expo SDK 58, the New Architecture and EAS Update, and that passes the Dec 14 native freeze. Performance budgets also need one named reference phone.

## Considered Options

1. **`expo-sqlite` with `useSQLCipher: true` and `enableFTS: true`, behind a `SqlDriver` port.**
2. `op-sqlite` (SQLCipher 4.19 and sqlite-vec, but it clashes with `expo-updates` on iOS without `useThirdPartySQLitePod`).
3. WatermelonDB or RxDB on top of SQLite.

## Decision Outcome

Chosen option 1. `op-sqlite` remains a v1.1 swap adapter behind the same port; it is not installed in v1.

- **Silent-plaintext guard:** after `PRAGMA key`, `PRAGMA cipher_version` must return a value. Otherwise the app fails with `CipherUnavailable`, which is fatal and never writes plaintext.
- The DEK is 256 random bits in SecureStore (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, no biometric binding) and is passed as a raw key.
- expo-sqlite's bundled sqlite-vec is **not** shipped: no iOS framework, and a 4 KB-aligned Android `.so` that Google Play blocks from 1 Feb 2027. Vectors use the JS quantized index.
- **RefDevice-A** is a 2024–2025 mid-range Android phone in the Galaxy A16/A25 class: 4–6 GB RAM, 2× Cortex-A76/A78 + 6× A55, Android 14+. The floor device has 4 GB RAM. The actual unit is recorded here when bought (optional hardware, founder).
- **Android OpenSSL risk:** expo-sqlite links OpenSSL 3.3.2, which is out of support (expo/expo#51975). Exposure is low (local file crypto, no network TLS through it). **The founder must accept this residual risk**; until then this item stays open.

### Consequences

- Good: one Expo-maintained native module, compatible with EAS Update and the New Architecture.
- Bad: no native vector extension in v1; vector search must meet its budget in JS (spike 6).
- Bad: the OpenSSL version is outside our control until Expo updates it.

### Confirmation

- `packages/storage` bootstrap tests cover the key, `cipher_version` and migration steps.
- The 16 KB `.so` alignment check on release AABs (W6, CI) keeps the sqlite-vec mistake out.

### Spike 2 result (M0, Android emulator API 35, 2026-12-07)

- **Pass, open and migrate:** "SQLCipher 4.17.0 community · schema v1 · applied 1"; warm start and reinstall "applied 0" with the same key. The database file has no `SQLite format 3` header and no readable table text, nor does its WAL.
- **Pass, wrong key and missing cipher (stage 5, same emulator):** a wrong key gives `WrongKeyOrCorrupt` and leaves the file untouched; an un-keyed open (what a build without SQLCipher sees) cannot read the file, and the `cipher_version` guard turns that build into `CipherUnavailable` (unit-tested). Open time with the raw key: 42.6 ms on the emulator. Details in `docs/spikes/M0-spikes.md` §2.
- **Open time** on RefDevice-A: not measured (no physical device).
- Evidence: `docs/spikes/m0-android-dev-build.md`, `docs/spikes/M0-spikes.md` and the screenshots next to them.
