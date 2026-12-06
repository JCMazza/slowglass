# 06 (raw): backup, device migration and subscription restore without accounts, as of 2026-12-06

**Topic:** backup and sync. **Scope:** user-owned, end-to-end encrypted backup and device migration with no sign-up; key and recovery UX; restoring subscriptions without accounts; whether v1 needs multi-device.

**What this overrides in `PLAN.md` / `03-plan-review-and-workstreams.md`:**
- §15 Auth (Supabase anonymous sign-in, then Sign in with Apple or Google).
- §16 `allowBackup=false`.
- §18 the account-deletion cascade.
- W5 "delete and export".

All of these are rewritten below for the local-first, no-account model.

**Legend:**
- **VERIFIED:** checked today against the primary source linked.
- **UNVERIFIED:** from memory or reasoning; check before relying on it.
- **DECISION:** my recommendation.

---

## 0. TL;DR

1. **No accounts are needed for backup.** Use what the platforms already give each user for free:
   - **iOS:** an iCloud Drive app container for the encrypted snapshot, and **iCloud Keychain**, which is always end-to-end encrypted, for the backup key.
   - **Android:** Auto Backup, which covers only our already-encrypted snapshot file. **Block Store**, which is end-to-end encrypted, holds the backup key.
   - **Everywhere:** a passphrase-free, portable **"Keepsake" file** protected by a **Spare Key** (recovery key). This covers iOS↔Android moves and any user who has the platform clouds turned off.
2. **Key design: envelope encryption with three keys.**
   - **DBK** (device DB key): local only. It encrypts the live SQLCipher database.
   - **BK** (backup key): escrowed in the platform keychain or Block Store, and wrapped by the Spare Key.
   - **CEK** (content key): a fresh key for each snapshot.
   - Deleting BK from escrow crypto-shreds every old snapshot. That is the "Delete everything" guarantee.
3. **Format: a logical snapshot, not a database copy.**
   - Sections, NDJSON, compressed, then chunked AES-256-GCM using the STREAM construction.
   - It is versioned and migrated on restore. Sections the app doesn't recognise (such as future gamification data) pass through untouched.
   - The same pipeline produces the plaintext "Export my data" file.
4. **Subscriptions without accounts:**
   - Generate a random UUIDv4 **`household_id`** on first launch. Use it as the RevenueCat **custom App User ID** from the start, so we never create anonymous IDs and never call `logOut()`.
   - The ID travels inside the encrypted backup and the key escrow, so entitlements follow the user across reinstalls, new phones and even iOS↔Android **without a restore tap**.
   - Keep RevenueCat's default **"Transfer to new App User ID"** restore behavior and a visible **Restore Purchases** button as the fallback.
5. **Multi-device: not in v1.** Move between devices, but keep one active device at a time.
   - Make the data model sync-ready now: UUIDv7 IDs, per-row `rev` and `updated_at`, tombstones, and a monotonic `change_seq`.
   - Add sync in v1.2 together with iPad and Watch.
6. **Cost: $0.** Storage counts against the user's own iCloud quota. Android Auto Backup **doesn't count toward the user's Drive quota**. Block Store, iCloud Keychain and Keychain sync are free. RevenueCat is free up to $2.5K MTR, then 1% (see §6.5).

---

## 1. Requirements recap (founder constraints applied to this topic)

| Constraint | What it means here |
|---|---|
| Local-first, no sign-up | No server-side user record and no email. The backup lives in storage the user already owns: iCloud, Google, or a file they hold. |
| Parity on smartness and UX | Restore must bring back **everything that makes Hollis smart**: Field Notes and tombstones, the ledger, episodes and embeddings, Open Threads, the utterance ledger (anti-repetition), the pinned persona version, Temperament, House Rules and appearance. Migration to a new phone of the same platform should need **zero typing** in the common case. |
| Privacy consent and policy | Backup is described in the policy and toggleable. "Export" and "Delete everything" are first-class. |
| Free-first | No paid storage. Avoid OAuth scopes that need paid security assessments. |
| Engineering quality | `BackupTarget` and `KeyEscrow` ports with one adapter per target. Typed `Result` errors. A pure, Node-testable `backup-core` package. Explicit complexity. |
| Founder: "we should be an easy adapter" | Backup destinations and key escrows follow the same port/adapter pattern as `ModelProvider`. Adding Google Drive or CloudKit later means one adapter plus one config entry. |

---

## 2. Platform facts (verified)

### 2.1 Apple

- **iCloud Keychain is always end-to-end encrypted. iCloud Drive and iCloud Backup are not, unless Advanced Data Protection is on.** Apple's table lists "Passwords and Keychain: End-to-end", "iCloud Drive: standard (Apple holds keys) unless ADP", and "iCloud Backup: standard unless ADP". **VERIFIED:** [Apple, iCloud data security overview](https://support.apple.com/en-us/102651).
  - **Implication:** we must encrypt our own snapshot. The key can safely sit in iCloud Keychain.
- **A local keychain item in an iCloud Backup cannot be restored to a different device.** The backup keychain is "encrypted with a key derived from the Secure Enclave UID … restored only to the same device". Items marked `ThisDeviceOnly` stay wrapped with the UID even in local backups. **VERIFIED:**
  - [iCloud Backup security](https://support.apple.com/guide/security/security-of-icloud-backup-sec2c21e7f49/web)
  - [Keybags](https://support.apple.com/guide/security/keybags-for-data-protection-sec6483d5760/web)
  - [Keychain data protection](https://support.apple.com/guide/security/keychain-data-protection-secb0694df1a/web)
  - **Implication:** an SQLCipher database inside an iCloud device backup is **unreadable on a new iPhone** unless its key arrives some other way. That way is **iCloud Keychain sync (`kSecAttrSynchronizable`)**.
- **`expo-secure-store` 58.0.3** exposes `keychainAccessible`, `accessGroup` and `requireAuthentication`, but **no `synchronizable` option**. Values above about 2 KB may be refused on some iOS versions. **VERIFIED:** [Expo SecureStore docs](https://docs.expo.dev/versions/latest/sdk/securestore/).
  - `react-native-sensitive-info` 6.1.6 (Nitro, New Architecture) has `iosSynchronizable`. **VERIFIED:** README at [github.com/mCodex/react-native-sensitive-info](https://github.com/mCodex/react-native-sensitive-info).
  - **DECISION:** use a ~100-line local Expo module (`modules/key-escrow`, Swift `SecItem*` with `kSecAttrSynchronizable=true` and `kSecAttrAccessibleAfterFirstUnlock`), not a second keychain library. It shares one JS interface with the Android Block Store side.
- **iCloud Drive from Expo:** `react-native-cloud-storage` 3.3.0 (kuatsu, 2026-10-23, MIT). **VERIFIED:** [README](https://github.com/kuatsu/react-native-cloud-storage) and [Expo install docs](https://react-native-cloud-storage.oss.kuatsu.de/docs/installation/expo).
  - Native iCloud (ubiquity container) with an Expo config plugin (`iCloudContainerIdentifier`, `iCloudContainerEnvironment`). Requires the New Architecture and a dev client.
  - Supports Google Drive through the REST API with an access token you supply.
  - Has scopes (app-data vs documents), `isCloudAvailable()` and `triggerSync`/`downloadFile`.
  - Container ID defaults to `iCloud.$BUNDLE_ID`.
  - Expo's own `ios.usesIcloudStorage` flag is for the DocumentPicker. **VERIFIED:** [Expo app config](https://docs.expo.dev/versions/latest/config/app/).
- **CloudKit:** no maintained RN/Expo package (npm search 2026-12-06 found only CloudKit JS wrappers).
  - Third-party data in CloudKit is end-to-end encrypted only for "encrypted fields and assets" or with ADP. **VERIFIED:** the same Apple overview page.
  - **DECISION:** CloudKit isn't worth a custom module for v1 snapshots. Revisit for v1.2 sync (§7).
- **AppMigrationKit (iOS 26.1+, iOS 26.3+ for users)** lets an app export and import its on-device data during Apple's "Transfer to Android" flow, and vice versa.
  - It needs an app extension, App Store Connect "OS data transfer" mapping (Android package plus SHA-256 cert), and Google-side setup.
  - **PARTIALLY VERIFIED** (Apple ASC help and DTS forum via search): [ASC: Set up OS data transfer](https://developer.apple.com/help/app-store-connect/manage-your-team/set-up-os-data-transfer), [forum 807692](https://developer.apple.com/forums/thread/807692).
  - **DECISION:** v1.1 nice-to-have. The Keepsake file covers iOS↔Android in v1.
- **DeviceCheck** keeps 2 bits per device per developer, surviving reinstall and erase. Useful to stop repeated 7-day previews without accounts. The DPLA says not to rely on it alone and to offer a reset path. **VERIFIED** (WWDC18/21/25 via search): [WWDC21 10244](https://developer.apple.com/videos/play/wwdc2021/10244/).
  - App Attest keys **do not** survive reinstall and are not backed up. That is fine: re-attest after a restore.

### 2.2 Android

- **Auto Backup** (from developer.android.com, **VERIFIED**, [Auto Backup](https://developer.android.com/identity/data/autobackup)):
  - Data goes to a private Google Drive folder and is **end-to-end encrypted on Android 9+ with the device PIN, pattern or password**.
  - The limit is **25 MB per app**, and the backup **doesn't count toward the user's Drive quota**.
  - **Only the most recent backup is kept.**
  - It runs when backup is enabled, **≥24 h have passed since the last backup**, the device is idle, and it is on Wi-Fi.
  - Restore happens **after the APK installs and before first launch**, at device setup or reinstall.
  - Android 12+ uses `<data-extraction-rules>` with separate `<cloud-backup disableIfNoEncryptionCapabilities>` and `<device-transfer>` sections.
  - **`<cross-platform-transfer platform="ios">` exists from Android 16 QPR2.**
  - Some OEMs still do device-to-device transfer even when `allowBackup=false`.
- **The Keystore is not backed up.** expo-secure-store values are lost after a restore because "entries are deleted from the Android Key Store when the app is uninstalled". The plugin auto-excludes SecureStore from backup unless you supply custom rules, in which case **you must exclude it yourself**. **VERIFIED:** [Expo SecureStore docs](https://docs.expo.dev/versions/latest/sdk/securestore/).
- **Block Store** (`play-services-auth-blockstore:16.4.0`):
  - Up to **16 entries of ≤4 KB**, keyed. **End-to-end encrypted** when the device runs Android 9+ and has a screen lock; check with `isEndToEndEncryptionAvailable()`.
  - Opt into the cloud with `setShouldBackupToCloud(true)`.
  - **Data persists across uninstall and reinstall** (with Backup services on) and moves during device-to-device and cloud restore.
  - Only the same package and signature can read it.
  - **VERIFIED:** [Block Store](https://developers.google.com/identity/blockstore/android).
  - No RN wrapper exists on npm (searched), so it lives in the same local Expo module (`modules/key-escrow`, Kotlin).
- **Google Drive appDataFolder:** `drive.appdata` is listed under **non-sensitive** scopes, so it needs only basic OAuth app verification and no CASA security assessment. **VERIFIED:** [Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).
  - It still needs Google Sign-In and a Google Cloud OAuth consent screen. Unlike Auto Backup, appDataFolder files count against the user's Drive quota (**UNVERIFIED**).
- **Play Integrity "device recall"** (3 bits per device, kept 3 years) is **beta, gated on minimum production usage thresholds**, so it isn't available at launch. **VERIFIED:** [Device recall](https://developer.android.com/google/play/integrity/device-recall).
  - Until then, Block Store (survives reinstall) is the account-less way to remember "preview used".

### 2.3 RevenueCat (VERIFIED, docs fetched 2026-12-06)

- **Anonymous IDs** (`$RCAnonymousID:…`) are cached on the device. **Reinstalling generates a new one.** They "are not able to share subscription status across apps and platforms". [Identifying customers](https://www.revenuecat.com/docs/customers/identifying-customers)
- **Custom App User IDs** restore access after a reinstall "without requiring a restore" and work "across any other platform". "App User IDs should not be guessable … a UUID (RFC 4122 version 4) is recommended." To never create anonymous IDs: "only configure the SDK with a custom App User ID, and never call `.logout()`". (same page)
- **Restore behavior** (Project settings → General → "Transferring purchases seen on multiple App User IDs"). Source: [Restore behavior](https://www.revenuecat.com/docs/projects/restore-behavior).
  - **"Transfer to new App User ID" is the default.** It is "Required to allow customers to restore transactions after uninstalling / reinstalling" for apps without login.
  - If the receipt's owner is anonymous, the IDs are **aliased** rather than transferred.
  - "Keep with original" is only for apps that require accounts. "Share (legacy)" can't be chosen on new projects.
  - A sandbox-only override exists.
- **Restore UX** ([Restoring purchases](https://www.revenuecat.com/docs/getting-started/restoring-purchases)):
  - `restorePurchases()` must be **user-initiated** because it can show OS sign-in prompts.
  - `syncPurchases()` is the silent programmatic version.
  - On iOS 15+, RevenueCat's recommended fix for "paywall after reinstall" is: if there's no active entitlement but `Transaction.currentEntitlements` has a verified transaction, call `syncPurchases` once per install.
  - **Android caveat:** with Billing Client 8, *consumed* one-time purchases by anonymous users can't be recovered. RevenueCat recommends including its SharedPreferences file (`RevenueCatBackupAgent.REVENUECAT_PREFS_FILE_NAME`) in Auto Backup.
- **Pricing:** free to $2,500 MTR, then 1% of MTR. **VERIFIED:** [revenuecat.com/pricing](https://www.revenuecat.com/pricing/).

### 2.4 Crypto and storage libraries (npm registry, 2026-12-06)

| Package | Latest | Notes |
|---|---|---|
| `react-native-quick-crypto` | 1.1.10 (2026-11-17) | Nitro/JSI, Node `crypto` API. Coverage doc lists **Argon2id, HKDF, PBKDF2, scrypt, AES-GCM, ChaCha20-Poly1305, XChaCha20-Poly1305**. README: **RN 0.88+ needs `react-native-nitro-modules` ≥0.36**. Expo via `expo install` and prebuild. **VERIFIED:** [README](https://github.com/margelo/react-native-quick-crypto), [coverage](https://github.com/margelo/react-native-quick-crypto/blob/main/.docs/implementation-coverage.md). |
| `react-native-libsodium` | 1.7.0 (2026-02-09) | Expo plugin. Has `crypto_pwhash` (Argon2id), XChaCha20-Poly1305 AEAD, `secretbox`, `kdf`, and `_unstable_` HKDF. **No `secretstream`**. The example targets RN 0.83, so **RN 0.88 is UNVERIFIED**. [README](https://github.com/serenity-kit/react-native-libsodium) |
| `expo-crypto` | 58.0.9 | First-party. **AES-GCM** (`AESEncryptionKey`, `aesEncryptAsync` with `additionalData`, 12-byte nonce, 16-byte tag) and `getRandomBytes`. **No KDF, no HKDF, no HMAC.** **VERIFIED:** [docs](https://docs.expo.dev/versions/latest/sdk/crypto/). |
| `expo-sqlite` | 58.0.18 | `useSQLCipher` config-plugin flag (not in Expo Go). The docs warn that `PRAGMA key` **silently does nothing** without SQLCipher, so assert `PRAGMA cipher_version`. Also `serializeAsync`, `deserializeDatabaseAsync`, `backupDatabaseAsync`, and an optional `withSQLiteVecExtension`. **VERIFIED:** [docs](https://docs.expo.dev/versions/latest/sdk/sqlite/). |
| `expo-file-system` | SDK 58 | `File.open()` gives a `FileHandle` with chunked `readBytes` and `offset`, so streaming is possible. Has `pickFileAsync`/`pickDirectoryAsync`; combine with `expo-sharing`. **VERIFIED:** [docs](https://docs.expo.dev/versions/latest/sdk/filesystem/). |
| `fflate` | 0.8.3 | Pure-JS deflate/gzip, MIT. Payloads are small, so it's adequate. A native zstd isn't worth adding. |
| `react-native-cloud-storage` | 3.3.0 | See §2.1. |

**DECISION, one crypto dependency:** `react-native-quick-crypto`.
- It mirrors Node's `crypto`, so the pure `packages/backup-core` runs unchanged under **Vitest on Node with real crypto**. That means real test vectors, not mocks.
- It covers Argon2id (for the optional passphrase), HKDF and AES-GCM in one Nitro module. M0 is already confirming Nitro for RN 0.88.
- Hide it behind a `CryptoPort` so libsodium or expo-crypto could be swapped in.
- **Cipher: AES-256-GCM.** XChaCha20 is also fine, but AES-GCM with HKDF-SHA256 is **in WebCrypto**. A user, or an open-source "Open my Keepsake" page on `apps/web` that works offline in the browser, can decrypt their own data without our app. That is real data portability.

---

## 3. Recommended design

### 3.1 Keys (envelope encryption)

```
DBK  (256-bit, random)   -> encrypts the live SQLCipher DB. Local only:
                            iOS Keychain AfterFirstUnlockThisDeviceOnly;
                            Android Keystore-backed SecureStore. Never backed up.
BK   (256-bit, random)   -> "backup key". Created on first launch.
                            Escrowed raw in iCloud Keychain (synchronizable) /
                            Block Store (setShouldBackupToCloud only if E2E available).
                            Also wrapped by the Spare Key (and optionally a passphrase)
                            inside every snapshot header.
CEK  (256-bit, random, per snapshot) -> encrypts the payload; wrapped by BK.
SK   "Spare Key" (recovery key): 128 bits of entropy, shown to the user.
                            KEK_sk = HKDF-SHA256(SK, salt, "slowglass/spare-key/v1").
                            High entropy, so no slow KDF is needed (fast restore, WebCrypto-compatible).
PP   optional passphrase (v1.1): KEK_pp = Argon2id(PP, salt, m=46 MiB, t=1, p=1)
                            (OWASP minimum options: 46 MiB/t1 or 19 MiB/t2), benchmarked on a low-end Android.
household_id (UUIDv4)    -> RevenueCat App User ID; stored in escrow next to BK and inside the payload.
```

Why envelope encryption:
- Rotating the Spare Key or adding a passphrase only re-wraps 32 bytes.
- **"Delete everything" = delete BK from escrow plus delete the cloud snapshots.** Any copy of a snapshot that survives (an old Auto Backup generation, a forgotten Keepsake) can't be decrypted without the Spare Key. Tell the user this.
- OWASP Argon2id parameters are **VERIFIED**: [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

### 3.2 Snapshot format `.sgk` ("Glasshouse Keepsake"), spec-first

```
magic       8 B   "SGLASS\0" + formatVersion(u8)
headerLen   u32 LE
header      CBOR/JSON (canonical), authenticated as AAD of every chunk:
  { fmt: 1, suite: "A256GCM-STREAM-1MiB", createdAt, appVersion, schemaVersion,
    platform, chunkSize, chunkCount,
    wraps: [ {kind:"escrow", wrappedCEK},                    // CEK under BK
             {kind:"spare-key", salt, wrappedBK},            // BK under KEK_sk
             {kind:"passphrase", kdf:{argon2id,m,t,p}, salt, wrappedBK}? ] }
  // NO household_id, no counts by type, no names in the header (no metadata leak beyond size)
chunks      for i in 0..n-1:
            AES-256-GCM(key=CEK, nonce = 96-bit BE(i), AAD = SHA-256(header) || u32(i) || u8(isFinal))
```

- **STREAM construction** (counter nonce plus a final-chunk flag in the AAD) blocks reordering, truncation and chunk splicing. Counter nonces are safe because the CEK is fresh for every snapshot. Reference: Hoang, Reyhanitabar, Rogaway and Vizár, "Online Authenticated-Encryption and its Nonce-Reuse Misuse-Resistance", CRYPTO 2015. **UNVERIFIED** citation detail; the construction itself is standard.
- **Plaintext payload** (before deflate): a `manifest.json` plus one NDJSON section per aggregate:
  - `field_notes` (with `valid_from`/`valid_to`, source, pencil/ink, pinned, sensitivity)
  - `tombstones`, `ledger.shots`, `ledger.supplies`, `ledger.appointments`, `checkins`
  - `episodes` (with `embedding_model`, embeddings as int8 or float16 base64)
  - `open_threads`, `utterances`, `transcripts` (kept within the 90-day window), `persona` (pinned version), `temperament`, `house_rules`, `appearance`, `settings`
  - `consents` (receipts with policy version), `entitlement` (`household_id`, preview start)
  - `ext.*`: opaque, version-tagged sections for features not yet designed, such as the gamification/brumation spec.
- **Excluded:** DBK, App Attest key IDs, push tokens, analytics IDs (a new PostHog distinct ID after a restore is more private), caches, and anything said off the record (never stored to begin with).
- **Forward compatibility:**
  - Unknown `ext.*` sections are kept verbatim and re-emitted.
  - If a snapshot's `schemaVersion` is newer than the app's, fail with `UnsupportedVersion` ("update Slowglass to open this").
  - Older snapshots run through a chain of pure `migrate_vN_to_vN+1(section)` functions.

### 3.3 Ports and adapters ("easy adapter")

```ts
// packages/core (frozen port; proposed to the orchestrator)
interface BackupTarget {            // one adapter per destination
  readonly id: 'icloud-drive' | 'android-autobackup' | 'keepsake-file' | 'local-mirror' | 'gdrive-appdata' | 'cloudkit';
  readonly caps: { automatic: boolean; survivesReinstall: boolean; crossPlatform: boolean; maxBytes?: number; rpoHint: 'immediate'|'daily'|'manual' };
  isAvailable(): Promise<Result<boolean, BackupError>>;
  write(snapshot: SnapshotFile): Promise<Result<WriteReceipt, BackupError>>;  // atomic: tmp + rename
  latest(): Promise<Result<SnapshotRef | null, BackupError>>;
  read(ref: SnapshotRef): Promise<Result<ReadableBytes, BackupError>>;
  purge(): Promise<Result<void, BackupError>>;
}
interface KeyEscrow {               // iCloud Keychain (sync) | Block Store | none
  readonly id: 'icloud-keychain' | 'block-store' | 'none';
  put(name: 'bk'|'household'|'preview', bytes: Uint8Array): Promise<Result<void, EscrowError>>;
  get(name): Promise<Result<Uint8Array | null, EscrowError>>;
  delete(name): Promise<Result<void, EscrowError>>;
  isEndToEnd(): Promise<boolean>;
}
type BackupError =
  | { kind: 'CloudUnavailable' } | { kind: 'QuotaExceeded'; bytes: number }
  | { kind: 'WrongKey' } | { kind: 'Corrupt'; chunk?: number }
  | { kind: 'UnsupportedVersion'; found: number; max: number }
  | { kind: 'Io'; cause: string /* no content */ } | { kind: 'Cancelled' }
  | { kind: 'EscrowUnavailable' };
```

- `packages/backup-core` is pure TypeScript: serialize, migrate, the envelope, and STREAM encrypt/decrypt over a `CryptoPort`. It has no React Native imports and is boundary-lint enforced.
- Adapters live in `apps/mobile/src/adapters/backup/*` and in `modules/key-escrow` (a local Expo module, Swift and Kotlin).
- Composition root config: `backup: { targets: { ios: ['icloud-drive','local-mirror'], android: ['android-autobackup'] }, escrow: {...} }`.

### 3.4 Where things live, per platform (DECISION)

| | iOS | Android |
|---|---|---|
| Live DB (SQLCipher, DBK) | `Library/Application Support`, `isExcludedFromBackup=true` | `databases/`, excluded in data-extraction rules |
| Automatic snapshot target 1 | **iCloud Drive ubiquity container**, hidden app-data scope, via `react-native-cloud-storage`. Survives app deletion and reinstall, and moves to a new iPhone. Written within minutes of a change. | **`files/backup/latest.sgk`** included in `<cloud-backup>` **and** `<device-transfer>`. The 25 MB cap is ample. Up to ~24 h lag. Only the newest copy is kept. |
| Automatic snapshot target 2 | `local-mirror`: `Application Support/backup/latest.sgk` included in iCloud device backup, for users with iCloud Drive off but iCloud Backup on | Also include RevenueCat's prefs file, per RevenueCat's recommendation |
| BK + household_id escrow | **iCloud Keychain**, `kSecAttrSynchronizable`, AfterFirstUnlock, end-to-end encrypted | **Block Store**, with `setShouldBackupToCloud(true)` only when `isEndToEndEncryptionAvailable()`. Survives reinstall. |
| Manual / cross-platform | **Keepsake file** through the share sheet (Files, AirDrop, any cloud, email) | Keepsake through the SAF picker or share sheet |
| Excluded from any backup | DBK, SecureStore, caches | **SecureStore prefs** (must be listed explicitly, because custom rules disable the auto-exclusion), DBK, caches |

`allowBackup` goes from `false` to **`true` with include-only rules**, through a small config plugin. This changes the frozen `app.config` and is **proposed to the orchestrator**. `disableIfNoEncryptionCapabilities="false"` is acceptable for the snapshot, because it is already encrypted under BK.

### 3.5 Algorithms and complexity (hot paths)

- **Dirty tracking:** one monotonic `change_seq` (an INTEGER row) is bumped by a trigger on every write to a backed-up table.
  - A snapshot is due when `change_seq > last_snapshot_seq`. The check is **O(1)**.
  - Triggers: app goes to background (AppState) with a ≥10-minute debounce, plus *immediately* after Forget, topic wipe or Strike.
  - The immediate trigger means "forgotten" data leaves iCloud Drive within seconds. On Android it leaves within ≤24 h (disclosed).
- **Snapshot build:** **O(n)** time over n rows. Rows stream section by section through deflate and 1 MiB GCM chunks into a temp file, then an atomic rename. Memory is **O(chunk) = O(1 MiB)**, independent of history size.
  - Size estimate (**UNVERIFIED**, to benchmark): a heavy user has about 90 days × 60 messages × 400 B ≈ 2.2 MB of transcript, plus about 5k episodes × (384-d int8 ≈ 0.4 KB) ≈ 2 MB, plus <1 MB for notes and ledger. That's about 5 MB raw and about 2 MB compressed. Well under the 25 MB Auto Backup cap.
  - **Budget gate in CI:** a 10× synthetic user (≈50 MB raw) snapshots in under 3 s on a Pixel 4a-class emulator, and the payload stays under 20 MB.
- **Restore:**
  1. Header parse and AEAD-verify unwrap is O(1).
  2. Stream-decrypt with per-chunk authentication, inflate, then zod-validate each NDJSON line, all O(n).
  3. Migrate by chaining pure functions, O(n·k) for k version steps.
  4. Bulk insert into a **fresh** database in one transaction with prepared statements, O(n log n) because of B-tree index maintenance. Then swap the DB file atomically, so a half-restore can't happen.
- **After restore:**
  - `Purchases.configure({ appUserID: household_id })`.
  - Re-attest the install with the relay (App Attest / Play Integrity).
  - **Rebuild local notifications from the ledger**, since scheduled notifications don't migrate.
  - If `embedding_model` doesn't match this device's embedder (e.g. iOS vs Android on-device model), re-embed lazily in a low-priority background queue, O(n). Until then, retrieval falls back to the lexical/FTS half of the hybrid search, so Hollis stays smart.
- **Generations:** keep `latest` plus `previous` on iCloud Drive and the local mirror. If `latest` fails authentication, use `previous`. Auto Backup keeps only one copy, by platform design.

### 3.6 Restore detection on first launch (state machine)

```
Fresh install ─► [probe in parallel, 2 s budget]
  ├─ escrow.get('bk') ✓ and target.latest() ✓ ─► "Welcome back — Hollis kept your notebook." (one tap) ─► restore
  ├─ target.latest() ✓ but no BK               ─► "Enter your Spare Key" (paste / scan QR / type) ─► restore
  ├─ escrow has household_id only               ─► configure RevenueCat with it (entitlement survives) ─► new Glasshouse
  └─ nothing                                    ─► normal onboarding, with "I have a Keepsake file" link on The Door
```

Android: Auto Backup restores `files/backup/` *before* first launch, so the probe finds the file locally.

---

## 4. Recovery key (Spare Key) UX

**Prior art (UNVERIFIED specifics):**
- Signal's backups use a long recovery key that the user writes down, and Signal can't recover it.
- WhatsApp end-to-end backups offer a 64-digit key or a password escrowed in an HSM vault.
- Apple ADP requires a recovery contact or a recovery key.

Shared lessons: losing the key means losing the data, so collect it at a calm moment, verify it, and remind gently.

**DECISION for Slowglass:**
1. **Not during onboarding.** The bonding moment and The Door stay clean.
   - **Same-platform restore already works with no key**, through iCloud Keychain or Block Store.
   - The Spare Key is offered when there's something worth protecting: after the first Ring, or on day 3, whichever is later. It is framed in-world: *"I had a spare key cut for the Glasshouse. Keep it somewhere that isn't this phone."*
2. **Format:** 128 random bits plus a 2-character checksum, in Crockford Base32 (no I/L/O/U), as 7 groups of 4, e.g. `K7QH-…`.
   - Plus a **QR code** on a printable **Spare Key card** made with `expo-print`, with Hollis's engraving style.
   - Not BIP-39 words: the "seed phrase" look is associated with crypto scams and confuses this audience.
3. **Save options:** "Save to Passwords / password manager" (share-as-text), "Print or save card (PDF)", "Copy". Never sent to us.
4. **Verify:** the user types the last 4 characters or scans the QR before it counts as "kept".
5. **Status in Settings → "Keeping safe"** (also on the Potting Shed shelf):
   - "Last tucked away: Tuesday, iCloud Drive ✓"
   - "Spare Key: kept by iCloud Keychain ✓ · written down ✓"
   - Never a red badge or guilt copy. At most one gentle nudge at 14 days if no Spare Key exists and the user has more than N Field Notes.
6. **Passphrase alternative** (v1.1): for users who would rather remember than store. Argon2id with OWASP parameters, a strength meter, and a stated warning that a weak passphrase can be guessed by whoever holds the file.
7. **Lost everything** (no escrow, no Spare Key): an honest explanation that we can't recover it, because we never had it. The subscription still restores through the store (§5).

---

## 5. Subscriptions without accounts (DECISION)

- **Identity:**
  - `household_id = UUIDv4`, generated on first launch and written to escrow (iCloud Keychain / Block Store) and the snapshot payload.
  - `Purchases.configure({ apiKey, appUserID: household_id })`. Never `logOut()`, so no anonymous IDs ever exist.
  - This replaces §15's "Supabase uid as `app_user_id`".
- **What this gives:**
  - **Reinstall, same platform:** escrow survives reinstall (Block Store is verified; iCloud Keychain sync on iOS), so the same ID applies and the entitlement is live **with no restore tap**.
  - **New phone, same platform:** escrow and snapshot arrive, the same ID applies, and the entitlement is live.
  - **iPhone ↔ Android through a Keepsake:** the same ID applies, and the **Apple subscription unlocks Member on Android**. RevenueCat's custom IDs "can access the entitlements they have purchased on any platform". Managing or cancelling stays on the store where it was bought; the Cancel deep link must point there.
- **Fallback:** a visible **Restore Purchases** button (App Store 3.1.1/3.1.2 and RevenueCat best practice).
  - With the default **Transfer to new App User ID**, restoring moves the receipt to the current `household_id`. Only one household is active per store account at a time, which is the anti-sharing property we want.
  - On iOS, also run RevenueCat's **silent `syncPurchases` on launch** when `Transaction.currentEntitlements` is non-empty but the entitlement is inactive.
- **Bearer-ID risk:** whoever has `household_id` gets Member.
  - Mitigations: 122 bits of randomness; the ID is never shown, logged or sent to analytics; it lives only in end-to-end encrypted escrow and the encrypted snapshot.
  - The relay, which never trusts the client, checks entitlement server-side by `household_id`, and also counts **distinct attested installs per household** over 30 days. Above about 5, flag and require Restore Purchases from the store account. This is for the rate-limit/relay workstream.
  - The relay stores only `SHA-256(household_id)`.
- **Preview abuse without accounts** (the 7-day preview):
  - Store `preview_started_at` in escrow, which survives reinstall.
  - Add **DeviceCheck bit 0 = "preview used"** on iOS, with a timestamp-based reset after 12 months and a support reset path, as the DPLA requires.
  - On Android, use Block Store for now and Play Integrity device recall once eligible. Fail open; never block a real user.
- **Apple `appAccountToken` / Google obfuscated ID:** if the relay later enables RevenueCat's "Track new purchases from server-to-server notifications", the IDs must equal the App User ID **and be a valid UUIDv4**. `household_id` already satisfies this. **VERIFIED:** restore-behavior page.
- **Deletion:**
  - No accounts means App Store 5.1.1(v) and Google's account-deletion policy no longer apply. **UNVERIFIED** reading: both are triggered by "account creation"; recheck the current text of [Apple guideline 5.1.1](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage) and [Play 13327111](https://support.google.com/googleplay/android-developer/answer/13327111).
  - We still ship **"Delete everything"**:
    1. Local wipe.
    2. `purge()` every BackupTarget.
    3. Delete escrow (crypto-shred).
    4. Relay call to RevenueCat `DELETE /v1/subscribers/{household_id}` (**UNVERIFIED** endpoint path for 2026; verify) and purge of relay rate-limit state.
    5. A clear notice that the store subscription must be cancelled in the store.
  - Keep a web page explaining local deletion, for Data safety form completeness.

---

## 6. Store, privacy and compliance notes

1. **App Privacy (Apple):** data written to the user's own iCloud, which we can't access, is arguably not "collected", since Apple defines collection as transmission off-device in a form the developer or partners can access. **UNVERIFIED**; confirm against Apple's App Privacy Details page. RevenueCat still means "Purchases" plus "User ID" (`household_id`), not linked to identity.
2. **Play Data safety:** Auto Backup and Block Store are OS services that the developer can't access. Treat them as not collected/shared, and describe them in the policy. **UNVERIFIED**; check Play's Data safety guidance on "data processed ephemerally / end-to-end encrypted".
3. **Privacy policy sections:**
   - "Where your notebook lives" (device; your iCloud or Google backup; files you export).
   - "Keys" (we never hold them).
   - "Backup on/off".
   - "Export" (plaintext JSON, Markdown and PDF through the same pipeline, with a warning that it isn't encrypted).
   - "Delete everything".
   - MHMDA: consumer health data stays on the device or in user-owned storage, and the relay is stateless. W6 owns the legal text.
4. **Consent:**
   - Backup defaults to **on** for the platform's end-to-end encrypted paths, explained at onboarding's consent step, with a one-tap off switch.
   - Keepsake export is always user-initiated.
   - Consent receipts are restored, but if `policyVersion` changed, the user re-acknowledges on the new device.
5. **Export compliance:** this uses standard encryption only. Keep `ITSAppUsesNonExemptEncryption=false` per the existing launch doc; whether data-at-rest encryption qualifies for the exemption is **UNVERIFIED** and should be rechecked by W6.
6. **RevenueCat cost vs. free-first:** RevenueCat is $0 until $2.5K MTR, then 1%. That is usage-proportional like the LLM bill, and it saves the receipt-validation server we would otherwise build. The free alternative is `expo-iap`/StoreKit 2 plus Play Billing, with the Cloudflare Worker verifying JWS and purchase tokens. That loses free cross-platform entitlements and Paywalls. **Recommend keeping RevenueCat; founder to confirm.**

---

## 7. Multi-device: needed for v1? **No.** (DECISION)

**Why not:**
- The plan puts iPad and Watch in v1.2, and v1 is iPhone and Android phones only.
- A companion with one shell, one notebook and one Hollis is naturally used on one device.
- Real sync without a server account needs end-to-end encrypted replication with conflict resolution across platforms. That is a CRDT or per-row LWW log, plus either CloudKit (Apple-only) or our own encrypted relay store. That is a significant new attack surface and quota cost for little v1 value.

**What v1 does instead:**
- **Migration**, including iOS↔Android through a Keepsake.
- A **single-writer guard**: each snapshot records `deviceId` and `change_seq`. If a second device restores the same household while the first is still writing snapshots, the older device shows *"Hollis has moved to your other phone"* and offers to take him back. It never merges silently.

**Sync-ready data model now (cheap):**
- UUIDv7 primary keys (sortable, generated offline).
- Per-row `rev` (int), `updated_at` as an HLC string, and `device_id`.
- Soft deletes as tombstones. These already exist for memory "forget"; extend them to every table.
- `change_seq` for each table.

**v1.2 path:**
- **Option A (simplest, Apple-only):** CloudKit private DB with `encryptedValues` and our own BK-sealed blobs. Needs a local Expo module.
- **Option B (cross-platform):** an append-only encrypted op-log in Cloudflare R2/D1 or Durable Objects, keyed by `SHA-256(household_id)`, with payloads sealed under a BK-derived sync key, so the relay sees only ciphertext. Free-tier limits **UNVERIFIED** here; the relay researcher owns them.

---

## 8. Testing (fits `04-test-harness.md`)

- **Vitest (`backup-core`, ≥90%):**
  - Round-trip property tests (fast-check) over random datasets.
  - Every tamper case: flip a bit in the header, any chunk or the final flag; reorder, truncate, or splice two snapshots. Each must return `Corrupt` or `WrongKey`, never garbage.
  - Golden fixtures for every format version, with migrations tested from v1 to the current version.
  - WebCrypto cross-check: decrypt a Keepsake with `crypto.subtle` only, proving portability.
  - Spare Key checksum detects every single-character error and adjacent transposition.
- **Jest/RNTL:** restore state machine screens; status copy; no-guilt copy lint.
- **Maestro:**
  - `backup-restore` on the Android emulator: make data, run `adb shell bmgr backupnow <pkg>`, uninstall, install, then expect "Welcome back" (procedure per [Android testing backup](https://developer.android.com/identity/data/testingbackup)).
  - `keepsake-export-import`.
  - `delete-everything` (asserts that the escrow and snapshot are gone).
  - **iOS iCloud** paths can't run in CI simulators reliably (**UNVERIFIED**). Do a manual TestFlight pass on two real iPhones with the same Apple Account.
- **Privacy canary:** a unique string typed in chat must appear **only** inside ciphertext. Grep the snapshot bytes, Auto Backup staging and logs.
- **Perf gate:** snapshot of the 10× user in under 3 s and restore in under 6 s on the emulator baseline (**UNVERIFIED** targets).

---

## 9. Work breakdown and ownership proposal

| Item | Owner (per 03 doc) | Notes |
|---|---|---|
| `BackupTarget`, `KeyEscrow` ports, `BackupError` taxonomy, `.sgk` spec ADR | O (frozen contracts) | Spec first: ADR-00xx "Local-first backup" plus a JSON-Schema of the manifest |
| `packages/backup-core` | W2 (data platform) | Pure TypeScript. Tests in Node with real crypto. |
| `modules/key-escrow` (Swift iCloud Keychain sync, Kotlin Block Store) | W5 | Each about 150 lines. Needs Block Store E2E check and iCloud Keychain availability handling. |
| Adapters: iCloud Drive (`react-native-cloud-storage`), Auto Backup rules plugin, Keepsake (file system and sharing), local mirror | W5 | `app.config` changes are proposed to O: iCloud container entitlement, data-extraction rules, `allowBackup=true` |
| Spare Key, Keeping-safe and restore screens | W4 (W1 for the card art) | Copy reviewed by the founder |
| RevenueCat `household_id`, silent sync, Restore | W5 | Replaces Supabase-uid mapping |
| Policy text and Data safety answers | W6 | Resolve the UNVERIFIED items in §6 |

**Native dependencies to add before the freeze:** `react-native-quick-crypto` (plus `react-native-nitro-modules` ≥0.36 and `react-native-quick-base64`), `react-native-cloud-storage`, `fflate` (JS), and the local module `key-escrow`. `expo-sqlite` gets `useSQLCipher: true`; assert `PRAGMA cipher_version` at boot and crash closed in production if it's missing.

---

## 10. Open questions / UNVERIFIED list

1. Whether iOS keychain items persist after app deletion on iOS 26 (historically yes). The design doesn't depend on it, because synced items live in iCloud Keychain.
2. `react-native-cloud-storage` behavior when iCloud Drive is off but the user is signed in: does `isCloudAvailable()` return false? The library's NSFileCoordinator use also needs confirming.
3. Whether Google Drive appDataFolder counts against the user's quota, if we ever add a `gdrive-appdata` adapter (v1.1, optional, for on-demand Android backups).
4. Android: an app-initiated "back up now" isn't available to third-party apps (`bmgr` is adb-only). On Android, the user-facing "Back up now" is therefore the Keepsake export.
5. App Privacy / Data safety classification of OS-level, user-owned backups (§6).
6. RevenueCat REST v1/v2 delete-customer endpoint path in 2026.
7. AppMigrationKit and Android cross-platform transfer setup details on the Google side. Target v1.1, since it gives iOS↔Android migration with no file handling.
8. Argon2id timing on a low-end Android (for the passphrase option); benchmark before shipping.
9. Whether the plan's `ITSAppUsesNonExemptEncryption=false` still holds with user-facing backup encryption (W6/legal).
