---
id: SPEC-016
title: Backup key escrow (iCloud Keychain, Block Store)
status: draft
owner: W2
reviewers: [O, human]   # human: native dependency, key handling
safety_critical: true   # key material; separate test author required (SPEC-PROCESS §5)
systems: [app, key escrow port, key-escrow Expo module, Block Store, iCloud Keychain]
areas: [BACKUP]
adrs: [ADR-0002, ADR-0006]
flags: []
contracts: [packages/core/src/ports/key-escrow.ts, apps/mobile/modules/key-escrow (native API)]
supersedes: null
date: 2026-12-07
---

# SPEC-016: Backup key escrow

<!-- LITE SPEC (SPEC-PROCESS §14). Scope here is the escrow port, adapters and native module only
     (06 §6.2, §6.5). Backup snapshots, the Keepsake file, the Spare Key and restore are later SPEC-016
     sections (W2 backup-core). The tests were written by the implementer; a separate test author is still
     needed because this is safety-critical (key material). -->

## 1. Problem

With no accounts, a new phone can only open a backup if it gets the backup key (BK).

- Without escrow, the user must type the Spare Key, a 128-bit printable card.
- With escrow, the platform's end-to-end encrypted key sync can carry BK, so a Keepsake opens on a new phone with no typing. On iOS that is iCloud Keychain (synchronizable items). On Android it is Block Store (cloud backup only when it is E2E).

Escrow must never put BK anywhere that is not end-to-end encrypted. It must never be mistaken for "no key" when it is merely unavailable.

## 2. Goals and non-goals

- Goal: one small local Expo module (`apps/mobile/modules/key-escrow`) with a generic label API. Later slots (household id, erase tombstone, SG-ERS-007) then need no native rebuild after the Dec 14 freeze.
- Goal: the `KeyEscrow` core port on top of it (`bk` slot), plus a `none` adapter.
- Goal: evidence for the Dec 12 go/no-go (§6).
- Non-goal: snapshots, Keepsake, Spare Key and restore flow (later SPEC-016 sections).
- Non-goal: UI copy.

## 3. Requirements (EARS)

- SG-BACKUP-001 (event) When the app stores, retrieves or destroys BK, the key escrow shall use the `bk` slot and request cloud backup.
- SG-BACKUP-002 (unwanted) If the platform does not confirm end-to-end encryption, or gives an answer that is not a boolean, then the key escrow shall refuse to store and report `NotSupported`.
- SG-BACKUP-003 (unwanted) If a backup key is not exactly 32 bytes, then the key escrow shall refuse it before any native call.
- SG-BACKUP-004 (ubiquitous) The key escrow shall validate every native answer at the boundary and treat anything that is not lowercase hex or null as an error, never as a key.
- SG-BACKUP-005 (ubiquitous) The key escrow shall map native failures by class only: unavailable is `NotSupported`, bad input is `KeyInvalidated`, and any other failure is a retryable code, never `KeyMissing`.
- SG-BACKUP-006 (optional) Where the build is a dev build, the key escrow drill shall round-trip a random 32-byte value in the `drill` slot locally, without cloud backup, and delete it. The drill shall never write or delete the `bk` slot.
- SG-BACKUP-007 (unwanted) If the native module is not in the binary, then the app shall use the `none` adapter, which stores nothing and finds nothing.
- SG-BACKUP-008 (ubiquitous) The native module shall never log or include key bytes in an error message.

## 4. Correctness properties

| ID | Kind | Statement | Validates | Test |
|---|---|---|---|---|
| SPEC-016/P1 | invariant | ∀ calls to `store` through the port: a native `store` happens only after `isEndToEndEncryptionAvailable` answered `true` | SG-BACKUP-002 | `apps/mobile/src/platform/key-escrow/key-escrow.test.ts` |

### 4.1 Native API (`requireOptionalNativeModule('KeyEscrow')`)

| Function | Android (Block Store 16.4.0) | iOS (Keychain, UNVERIFIED) |
|---|---|---|
| `isEndToEndEncryptionAvailable(): boolean` | `BlockstoreClient.isEndToEndEncryptionAvailable` | always `true`: synchronizable Keychain items only sync through iCloud Keychain, which is end-to-end encrypted. If the user has it off, the item stays on the device. There is no API to ask whether it is on. |
| `store(label, hex, backupToCloud)` | `storeBytes` with `setKey(label)`, `setShouldBackupToCloud` | generic password, service `com.jcmazza.slowglass.escrow`, `kSecAttrSynchronizable` = backupToCloud, `AfterFirstUnlock` |
| `retrieve(label): hex \| null` | `retrieveBytes(keys=[label])` | `SecItemCopyMatching` (synchronizable any) |
| `remove(label): boolean` | `deleteBytes(keys=[label])` | `SecItemDelete` |

Labels match `^[a-z][a-z0-9-]{0,31}$`. Values are 1–1024 bytes as lowercase hex. Errors: `ERR_ESCROW_UNAVAILABLE`, `ERR_ESCROW_INPUT`, `ERR_ESCROW_IO` (the cause class name only).

## 5. Errors

| Failure | kind / code | Retry / fallback | User-visible state | Logged as |
|---|---|---|---|---|
| No Play services / Block Store, or no module | platform / NotSupported, NativeModuleMissing | `none` adapter; Spare Key restore | none (FEAT-01, silent) | `error{platform,…}` |
| Escrow not E2E (no screen lock or account) | platform / NotSupported | do not store; try again at the next backup | none | `error{platform,NotSupported}` |
| Bad label or value | storage / KeyInvalidated | none (programming error) | none | `error{storage,KeyInvalidated}` |
| Block Store task or keychain failure | storage / DeviceLocked (interim, `UNKNOWN_KEYSTORE_INTERIM`) | retry at the next backup | none | `error{storage,DeviceLocked}` |

## 6. Dec 12 go/no-go evidence

Criteria for "go":

1. The module compiles into the Android dev build.
2. A local round trip passes on a Play-enabled emulator.
3. The port refuses to store when E2E is unavailable.
4. The Swift code compiles in an iOS build (needs a Mac or a cloud build, which is queued for the founder because it is paid or not available).

| Check | Where | Result |
|---|---|---|
| Kotlin module compiles and autolinks (`expo-modules-autolinking` finds `key-escrow`) | Android dev build (`:key-escrow:compileDebugKotlin`, assembleDebug x86_64, 2026-12-07) | **PASS** |
| E2E availability on the emulator | `runEscrowDrill` on `slowglass_api35` (API 35 Google Play, read-only, no account or screen lock) | **PASS**: answers `false`, as expected without a screen lock |
| Local round trip and delete in the `drill` slot | `runEscrowDrill` | **PASS** (stored, read back equal, deleted, then `null`) |
| Port refuses without E2E | `runEscrowDrill` and unit tests | **PASS** (`NotSupported`, no native store) |
| Swift compiles; iCloud Keychain sync between two devices | iOS | **UNVERIFIED** (no Mac) |
| Cloud round trip with E2E on (screen lock + Google account) | Play device | **NOT RUN** (the read-only AVD has no account; signing in is the founder's call) |

Recommendation logic:

- If items 1–3 pass, Android is **go**, and iOS ships the same module with `none` as its runtime fallback until a Mac build verifies it.
- If item 1 fails, W2 recommends **no-go**: `KeyEscrow = none`, and restore needs the Spare Key (06 §6.5).

## 7. Complexity budget

Every operation is O(value bytes ≤ 1024) plus one IPC or keychain call. There is no hot path. The data structure is a single keyed slot per label.

| Operation | Runs when | Input bound | Time | Space | p95 budget | Bench ID | On breach |
|---|---|---|---|---|---|---|---|
| store / retrieve / remove | backup, restore, erase | ≤ 1 KiB | O(bytes) + 1 platform call | O(bytes) | ≤ 500 ms (Play services IPC, UNVERIFIED) | — | run off the UI path |

## 8. Open questions and UNVERIFIED items

- iOS is unverified: the Swift has never been compiled. Because apps cannot ask whether iCloud Keychain is on, the iOS port cannot tell "escrowed" from "kept on this device". The restore UX must not promise that BK has synced.
- Frozen port change (proposed to O): labelled slots for `household` and `erased` (SG-ERS-007), so erase can write the tombstone to Block Store.
- Composition root (O): wire `createDeviceKeyEscrow()` and a dev-gallery button for `runEscrowDrill`.
- Native dependency: `com.google.android.gms:play-services-auth-blockstore:16.4.0` and `play-services-base:18.5.0`, under the Android Software Development Kit License. Needs human review.
