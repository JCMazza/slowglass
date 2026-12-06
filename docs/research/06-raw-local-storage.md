# 06 (raw) — Local-first encrypted storage, memory schema and retrieval cost

Workstream input for: W2 (data platform and memory, now **on-device**), W4 (mobile core), O (native-dependency list, app config).
Date: 2026-12-06. Target: Expo SDK 58 / RN 0.88, New Architecture, Hermes, iOS + Android.
Status: research only. Nothing here edits frozen interfaces; schema and port names are **proposals** for O to land.

Legend: **[V]** verified today against a primary source (docs, package tarball, repo, or a local measurement). **[UNVERIFIED]** means inferred or second-hand, with a named spike to close it.

---

## 0. TL;DR (decisions proposed)

1. **Driver: `expo-sqlite` 58.x with `useSQLCipher: true` and `enableFTS: true`, behind a `SqlDriver` port with Drizzle on top.** `@op-engineering/op-sqlite` 19.x is the documented second adapter (Drizzle supports both), not the default. The reason is integration risk with `expo-updates` (OTA is core to the plan) and with the rest of the Expo SDK, not speed.
2. **Do not ship `withSQLiteVecExtension` (expo-sqlite's bundled sqlite-vec) in SDK 58.** It is broken on iOS (no `vec.xcframework` in the npm package) and its Android `vec.so` is 4 KB-aligned. Play blocks updates that are not 16 KB-ready from **1 Feb 2027**, before our launch. Both points were checked in the 58.0.18 tarball.
3. **Vector search is a `VectorIndex` port.** The default adapter is a TypeScript brute-force index over an in-memory, contiguous, **int8 + 1-bit** matrix: a binary-Hamming prefilter, then an exact int8/float rescore of the top ~80. One user has under 10k vectors for years, so **no ANN index is needed**. ANN would also make "forget" harder to guarantee. A small native dot-product kernel (Accelerate/NEON) or sqlite-vec (via op-sqlite, which ships a 16 KB-aligned build) are drop-in adapters if the perf spike needs them.
4. **Keys:** a random 256-bit DEK from `expo-crypto`, kept in `expo-secure-store` with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, applied as a **raw SQLCipher key** (`PRAGMA key = "x'…'"`, no PBKDF2 on open). Biometrics are an optional **app-lock gate** (`expo-local-authentication`), **never** `requireAuthentication` on the DEK. The OS invalidates biometric-bound keys when the user enrols a new fingerprint, and that would destroy the database.
5. **Platform hardening:** Android `allowBackup: false` **plus** `dataExtractionRules` that exclude everything from cloud backup *and* device transfer (allowBackup alone does not reliably stop D2D on Android 12+). On iOS, keep the default file protection class (C, Complete-Until-First-User-Authentication) on the DB, with SQLCipher on top. Class A (Complete) breaks background work and can cause SQLITE_IOERR mid-write when the phone locks. Never put the DB in an App Group container (widget). The widget gets a small non-sensitive snapshot instead.
6. **Schema:** typed ledger tables; **bitemporal** Field Notes (valid time `valid_from/valid_to`, plus transaction time `recorded_at/superseded_at`); pencil/ink; Pressed; episodes; open threads; utterance ledger; tombstones that keep **no text and no reversible embedding**; an append-only consent ledger (per-provider, for model-agnostic AI); a hash-chained audit log; per-model embedding rows (so model swaps re-embed lazily); and an append-only `domain_event` log as the extension point for the separate gamification spec.
7. **Forget means forget, physically:** FTS5 `secure-delete=1` on every FTS table, `PRAGMA secure_delete=ON`, the in-memory vector slot swap-removed and zeroed, a WAL checkpoint (TRUNCATE), and tombstones as keyed HMACs. Without FTS5 secure-delete, a deleted note can be **reconstructed from the old FTS segments** (this is SQLite's own warning).

---

## 1. Driver comparison (verified against SDK 58-era packages)

### 1.1 What I checked

- `expo-sqlite@58.0.18` (npm `latest`, published 2026-11-17; Expo docs list `~58.0.18` as the recommended version for SDK 58). I downloaded the tarball and inspected `ExpoSQLite.podspec`, `android/build.gradle`, the vendored sources and the bundled `vec.so` ELF headers. **[V]**
- `@op-engineering/op-sqlite@19.0.7` (npm `latest`, published 2026-12-03). I inspected the tarball's podspec, gradle file, vendored SQLCipher and bundled `libsqlite_vec.so` ELF headers. **[V]**

### 1.2 Feature matrix

| | expo-sqlite 58.0.18 | op-sqlite 19.0.7 |
|---|---|---|
| Ownership | Expo first-party, versioned with the SDK | One primary maintainer (OP Engineering / ospfranco) |
| SQLite core | 3.53.3 (vendored) **[V]** | 3.53.4 (vendored SQLCipher amalgamation) **[V]** |
| SQLCipher | `useSQLCipher` config plugin, Android/iOS/macOS, not in Expo Go **[V]**; SQLCipher **4.17.0** **[V]** | `"op-sqlite": {"sqlcipher": true}` in the app's package.json; SQLCipher **4.19.0** **[V]** |
| SQLCipher crypto backend | iOS: CommonCrypto (`-DSQLCIPHER_CRYPTO_CC`) **[V]**. Android: OpenSSL via `io.github.ronickg:openssl:3.3.2-1` **[V]** | iOS: `OpenSSL-Universal` pod (adds binary size). Android: `io.github.ronickg:openssl:3.6.2-3` **[V]** |
| OpenSSL support status | 3.3 is **out of upstream support** (expo/expo#51975 open) **[V]** | 3.6 is **also not on OpenSSL's supported list** (only 4.1, 4.0 and 3.5 LTS are) **[V]** |
| FTS5 | `enableFTS` defaults to `true` (FTS3/4/5) **[V]** | `"fts5": true` **[V]** |
| sqlite-vec | `withSQLiteVecExtension`; loaded with `loadExtensionAsync(bundledExtensions['sqlite-vec'])` **[V]**. **Broken:** no `vec.xcframework` in the npm package (expo/expo#43455, open since Feb 2026, still true in 58.0.18) **[V]**; Android `vec.so` LOAD alignment 0x1000 = 4 KB, not 16 KB (expo/expo#51329) **[V by ELF parse]**; bundled version v0.1.7-alpha.2 **[V]** | `"sqliteVec": true`; iOS `sqlitevec.xcframework` present; Android `libsqlite_vec.so` LOAD alignment 0x4000 = **16 KB-ready** **[V by ELF parse]**; also v0.1.7-alpha.2 **[V]** |
| SQLCipher + sqlite-vec together | Not documented either way; one third-party app enables both and crashed on Android for a packaging reason (icodesign/orbis#26) **[UNVERIFIED]** | Allowed by the build scripts; forbidden combinations raise at build time (e.g. sqlcipher + `iosSqlite`) **[V]** |
| expo-updates coexistence | Symbols renamed `sqlite3_*` → `exsqlite3_*` to avoid clashes (expo/expo#30824) **[V via PR]** | Known clash. Needs `expo.updates.useThirdPartySQLitePod=true` in `ios/Podfile.properties.json`, which makes EXUpdates depend on the `sqlite3` pod (present in expo-updates 58.0.23's podspec) **[V]**. Must not be installed alongside expo-sqlite **[V]** |
| Silent-plaintext trap | `PRAGMA key` is a **silent no-op** if the binary lacks SQLCipher (Expo Go, stale prebuild, platform override). Guard with `PRAGMA cipher_version` **[V]** | `open({encryptionKey})` is a dedicated API, but the same guard is still recommended |
| Sync API (JSI) | `openDatabaseSync`, `getAllSync`, … **[V]** | Sync by default; documented as the fastest RN SQLite **[V claim, not benchmarked here]** |
| Drizzle | `drizzle-orm/expo-sqlite` + migrator + `useLiveQuery`; Drizzle Studio dev plugin **[V]** | `drizzle-orm/op-sqlite` + `drizzle-orm/op-sqlite/migrator` **[V]** |
| Extras | `backupDatabaseAsync`, `serializeAsync`, session extension (`createSessionAsync`), `kv-store` **[V]** | Reactive queries, libsql/turso backends (not needed) |
| Build flags | `SQLITE_TEMP_STORE=2` (temp tables in memory, so no plaintext temp files), `SQLITE_ENABLE_MATH_FUNCTIONS`, `API_ARMOR`, `SESSION` **[V]** | iOS SQLCipher build uses `SQLITE_TEMP_STORE=3` **[V]** |

### 1.3 Recommendation and rationale

- **Default: expo-sqlite + SQLCipher + FTS5, without its sqlite-vec.**
  - It is first-party and moves with each SDK bump, which matters for a solo founder shipping OTA through `expo-updates`.
  - It avoids the documented duplicate-symbol problem with `expo-updates` on iOS.
  - It uses CommonCrypto on iOS (no OpenSSL there), and its temp store stays in memory.
  - It gives us Drizzle `useLiveQuery` and Drizzle Studio for free.
- **Fallback adapter: op-sqlite**, if the M0 spike shows that (a) the JS vector path misses budget and we want native sqlite-vec today, or (b) expo-sqlite's Android SQLCipher has a blocking defect. The `SqlDriver` port and Drizzle make this a contained swap: one adapter file plus the native-dependency change, and no domain code changes. This is the "easy adapter" property the founder asked for.
- **Re-evaluate expo-sqlite's sqlite-vec** when expo/expo#43455 (iOS framework) and #51329 (16 KB) are closed. Until then, `withSQLiteVecExtension` stays `false`, and a CI check (§9) fails any build whose APK contains a non-16 KB `.so`.
- **OpenSSL on Android (both drivers):** SQLCipher only uses libcrypto's AES-256-CBC, HMAC-SHA512 and PBKDF2. Most OpenSSL CVEs are in TLS/X.509/ASN.1, which we never call. This is still a supply-chain finding to record in the threat model. Track expo/expo#51975 and ronickg/ndkports#12 (a 3.5 LTS artifact) **[V issue state]**. Risk acceptance belongs to the founder.

### 1.4 Required guards (both drivers)

```ts
// packages/storage-sqlite/src/open.ts  (sketch, adapter-internal)
const db = SQLite.openDatabaseSync('slowglass.db');           // expo-sqlite
const c = db.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version');
if (!c?.cipher_version) return err({ kind: 'CipherUnavailable' }); // FATAL: never fall back to plaintext
db.execSync(`PRAGMA key = "x'${dekHex}'"`);                    // raw 256-bit key, no PBKDF2
db.getFirstSync('SELECT count(*) FROM sqlite_master');        // throws SQLITE_NOTADB on wrong key → 'WrongKeyOrCorrupt'
db.execSync(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;`);
```

- Raw-key syntax: SQLCipher docs, "Raw Key Data (Without Key Derivation)" `PRAGMA key = "x'<64 hex>'"` **[V]**. This skips the default PBKDF2-HMAC-SHA512 (256k iterations) on every cold open. Because the DEK is already 256 random bits, a KDF adds nothing. The HMAC sub-key is still derived cheaply (2 iterations) **[UNVERIFIED, second-hand]**.
- With op-sqlite, pass the same `x'…'` string as `encryptionKey`. Whether op-sqlite forwards it verbatim to `sqlite3_key` is **[UNVERIFIED]**; spike S-3 covers it.
- Keep **one connection per DB** (op-sqlite says so explicitly **[V]**; also good hygiene for expo-sqlite). Background readers use the same connection through the repository layer.

---

## 2. Key management

### 2.1 Design

```
expo-crypto.getRandomBytes(32) ──► DEK (256-bit) ──► SecureStore("sg.dek.v1",
                                                     keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY)
                                     │
                                     └─► SQLCipher raw key (PRAGMA key "x'…'")
Optional: BackupKey = Argon2id/scrypt(user recovery phrase)  ──► wraps an export (sqlcipher_export) for user-owned E2E backup
Optional: App lock = expo-local-authentication gate in front of UI (DEK NOT biometric-bound)
```

| Decision | Why | Source |
|---|---|---|
| Random DEK, not a user password | No accounts, no sign-up. The user never types a password, and a raw key means fast opens | founder req. 1 |
| `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` | Background tasks (BGAppRefresh drafting of Notes on the Doormat, Sunday Letter, retention job) can open the DB while the phone is locked after the first unlock. `THIS_DEVICE_ONLY` keeps the key out of iCloud Keychain and encrypted iTunes/Finder backups, so a copied DB file is useless without the device | expo-secure-store docs, constants list **[V]** |
| **No `requireAuthentication` on the DEK** | Values stored with `requireAuthentication: true` "become inaccessible if there are changes to the user's biometric settings, such as adding a new fingerprint". For a DEK that means **permanent data loss**. The read also blocks the JS thread | expo-secure-store docs **[V]** |
| Biometric = app-lock gate | `LocalAuthentication.authenticateAsync` before showing UI, with device-passcode fallback. Needs an `NSFaceIDUsageDescription` (`faceIDPermission` plugin option) | expo-local-authentication docs **[V]** |
| Fresh-install detection on iOS | iOS Keychain items **survive uninstall** when the app is reinstalled with the same bundle ID; Android SecureStore data does not **[V]**. On launch: if the DB file is missing but a DEK exists, the user reinstalled, so delete the stale DEK and generate a new one. Users expect uninstall to mean gone | expo-secure-store docs **[V]** |
| Android Auto Backup and SecureStore | The `expo-secure-store` plugin's `configureAndroidBackup: true` excludes its prefs from backup, because Keystore keys are deleted on uninstall and restored ciphertext could not be decrypted **[V]**. We go further and disable backup entirely (§3) | expo-secure-store docs **[V]** |
| Key size limit | Some iOS releases rejected SecureStore values above ~2048 bytes. A 64-hex DEK (64 B) is fine **[V]** | expo-secure-store docs |
| Rotation | `PRAGMA rekey = "x'…'"` (same raw form) **[V via SQLCipher docs, second-hand summary]**. Use `key_version` in `meta` and keep the old key until rekey commits | SQLCipher API |
| Full wipe (crypto-shredding) | Close the connection, delete `slowglass.db`, `-wal` and `-shm`, delete the SecureStore DEK, delete the cached embedding model and snapshots. Even if a flash block survives, it is ciphertext under a destroyed key | design |

### 2.2 Typed key errors (the KeyVault port)

`KeyVaultError = DeviceLocked | KeyMissing | KeyInvalidated | KeychainUnavailable | Unknown(cause)`.

- `DeviceLocked` is **expected** in background tasks that run before the first unlock. The task reschedules itself; it never crashes.
- `KeyMissing` while the DB exists is an anomaly: Android Keystore wipe, OS restore or device migration. Offer "Restore from backup" or "Start fresh". Never auto-delete user data without consent.

---

## 3. OS-level hardening

### 3.1 Android

- `android.allowBackup: false` in the app config ("no backup or restore of the application will ever be performed"; the default is the Android default, `true`) **[V Expo app config docs]**.
- **Also add `android:dataExtractionRules`** (Android 12+) that exclude all domains (`root`, `file`, `database`, `sharedpref`, `external`) from both `<cloud-backup>` and `<device-transfer>`. Android's 12 behaviour-change notes say that on some manufacturers' devices `allowBackup="false"` disables cloud backup but **not device-to-device transfer**. Sources disagree on how universal this is, so the safe position is both. This needs a small config plugin owned by O, because the Expo app config has no first-class key for it **[UNVERIFIED wording; secondary sources quoting developer.android.com]**.
- Keep `android:fullBackupContent` exclusions for API ≤30 (or `false`).
- **16 KB page size:** "Starting February 1, 2027, if your app updates don't support 16 KB memory page sizes, you won't be able to release these updates" (Android developers page, last updated 2026-11-30) **[V]**. Every bundled `.so` must have LOAD alignment of 0x4000 or more. The CI gate is in §9.

### 3.2 iOS

- Default Data Protection class without the entitlement: **Complete Until First User Authentication** (class C). `com.apple.developer.default-data-protection` raises it **[V secondary; Apple entitlement page linked below]**.
- **Recommendation: keep class C for the DB, and rely on SQLCipher plus a `THIS_DEVICE_ONLY` key.**
  - Class A (`NSFileProtectionComplete`) drops the file key about 10 s after lock. Open SQLite handles then start failing with I/O errors: no background drafting, and a risk of a torn write if the user locks during a streamed reply. Apple DTS: "data protection does not operate at the file descriptor level" **[V forum, secondary]**.
  - SQLCipher already gives at-rest encryption that does not depend on the lock state, and the key is device-bound.
- Optional stronger mode (later): put *exports and backups* under class A (`NSFileProtectionComplete`) via the file-system API, since they are not needed in the background.
- **Do not place the DB in an App Group container** (for the widget). A suspended process holding a SQLite lock in a shared container is killed (`0xdead10cc`). SQLCipher in shared containers also needs plaintext-header tricks **[UNVERIFIED, well-known; spike only if ever needed]**. The widget reads a tiny JSON snapshot (ring count, cycle-day label, no health text) written to the app group on change.
- iOS Keychain persistence after uninstall: see §2.1.

---

## 4. Drizzle ORM and on-device migrations

| Item | Finding |
|---|---|
| Versions | `drizzle-orm@0.45.4` / `drizzle-kit@0.31.11` stable; `1.0.0-beta.22` beta **[V npm]**. **Pin the stable 0.45.x** for v1. The 1.0 beta changes the migration folder layout (`<timestamp>_<name>/migration.sql`) **[V docs snippet]** |
| Setup | `drizzle.config.ts` with `dialect: 'sqlite'`, `driver: 'expo'` ("very important"); `babel-plugin-inline-import` for `.sql`; Metro `sourceExts.push('sql')` **[V Drizzle docs]**. The same config serves op-sqlite **[V]** |
| Runtime | `useMigrations(db, migrations)` from `drizzle-orm/expo-sqlite/migrator` (or `/op-sqlite/migrator`) **[V]**. Run it **after** `PRAGMA key` and the `cipher_version` guard |
| Virtual tables | Drizzle's schema DSL does not model FTS5/vec0 virtual tables or triggers. Use `drizzle-kit generate --custom --name=fts_notes` for hand-written SQL migrations **[V]** |
| STRICT tables | SQLite ≥3.37 supports `STRICT`; we ship 3.53 **[V version]**. Use `STRICT` in custom DDL where Drizzle allows it (or in custom migrations) so type drift fails loudly |

**On-device migration rules** (these differ from the server because we cannot roll back a phone):
1. **Forward-only, expand/contract.** OTA updates can carry migrations, but `expo-updates` can roll back to the embedded bundle. A rolled-back bundle must still run against a *newer* schema. So only additive migrations ship by OTA; destructive "contract" steps ship one store release later, behind `meta.schema_version` checks. A bundle that finds `schema_version > known_max` runs read-compatible and never down-migrates.
2. **Snapshot before migrating:** export a copy before any non-trivial migration (`sqlcipher_export` into an attached, same-key DB, or `backupDatabaseAsync`) and keep it until the next clean launch. Failure → `MigrationFailed` → restore the snapshot → app works on the old schema plus a telemetry-free local error log.
3. **Each migration runs in one transaction**, is idempotent, and is tested in CI against **fixture DBs from every shipped schema version** (Node + better-sqlite3 or op-sqlite's Node façade for schema logic; encryption is orthogonal and tested on device by Maestro).
4. Long backfills (re-embedding, FTS rebuild) are **not** migrations. They are resumable background jobs with a cursor in `meta`.

---

## 5. On-device memory schema (proposal for W2 → O)

Conventions:
- `INTEGER PRIMARY KEY` rowid (needed for FTS5 `content_rowid` and vector slots), plus `uid TEXT UNIQUE` (ULID) for export, backup merge and future sync.
- Instants are `INTEGER` epoch-ms UTC. Local-day semantics (Shot Day, cycle day) use `local_date TEXT 'YYYY-MM-DD'` + `tz TEXT`.
- Enums are `TEXT` with `CHECK`. JSON is `TEXT` validated by zod at the repository boundary, with a `schema_ver`.
- `STRICT` everywhere.

### 5.1 Tables

```sql
-- infra
meta(key TEXT PRIMARY KEY, value TEXT) STRICT;        -- schema_version, install_id, key_version, active_embedding_model, job cursors

-- LEDGER (authoritative; Hollis reads, never recalls)
regimen(id, uid, med_label, form CHECK(form IN('injection','oral')), schedule_json, started_on, ended_on, created_at);
dose_log(id, uid, regimen_id→regimen, taken_at, local_date, tz, dose_label_user TEXT, site TEXT, cycle_day INT,
         note, source CHECK(source IN('user','ritual','import')), created_at, deleted_at);
         -- idx (local_date), (regimen_id, taken_at)
checkin(id, uid, local_date, slot, food_noise INT CHECK(food_noise BETWEEN 0 AND 5), energy INT, mood INT,
        protein_g INT, water_ml INT, strength_done INT, note, created_at);  -- UNIQUE(local_date, slot)
side_effect(id, uid, occurred_at, local_date, kind, severity INT CHECK(severity BETWEEN 1 AND 5), cycle_day, note);
supply_item(id, uid, kind, label, qty, unit, refill_due_on, prior_auth_status, updated_at);
appointment(id, uid, at, tz, title, with_entity_id→entity, questions_json, debrief, status);

-- PEOPLE / THINGS
entity(id, uid, kind CHECK(kind IN('self','person','pet','place','org','thing')), display_name, created_at);
entity_alias(entity_id→entity, alias_norm TEXT, PRIMARY KEY(alias_norm, entity_id)) WITHOUT ROWID;

-- FIELD NOTES (bitemporal SPO)
field_note(
  id INTEGER PRIMARY KEY, uid TEXT UNIQUE,
  lineage_uid TEXT NOT NULL,            -- stable across versions of "the same note"
  subject_entity_id INT NOT NULL REFERENCES entity,
  predicate TEXT NOT NULL,              -- controlled vocab + 'x:' free predicates
  cardinality TEXT CHECK(cardinality IN('one','many')) NOT NULL,
  object_text TEXT, object_entity_id INT REFERENCES entity,
  text TEXT NOT NULL CHECK(length(text) <= 200),   -- rendered sentence shown in the Specimen Cabinet
  kind TEXT CHECK(kind IN('identity','preference','person','goal','event','health','routine','boundary')),
  sensitivity TEXT CHECK(sensitivity IN('normal','health','crisis')) NOT NULL,
  ink TEXT CHECK(ink IN('pencil','ink')) NOT NULL DEFAULT 'pencil',   -- pencil = model-inferred, unconfirmed
  pressed INT NOT NULL DEFAULT 0,       -- pinned
  user_locked INT NOT NULL DEFAULT 0,   -- extractor may not modify
  source_kind TEXT CHECK(source_kind IN('chat','onboarding','user','consolidation','ritual')),
  source_ref TEXT,                      -- message uid / episode uid (receipt)
  confidence REAL, importance INT,
  valid_from INT, valid_to INT,         -- VALID TIME: when it is true in the user's world (NULL valid_to = still true)
  recorded_at INT NOT NULL,             -- TRANSACTION TIME: when Hollis learned this version
  superseded_at INT,                    -- TRANSACTION TIME end: when this version stopped being Hollis's belief
  superseded_by INT REFERENCES field_note,
  status TEXT CHECK(status IN('active','struck')) NOT NULL DEFAULT 'active',  -- struck = user said "that was never true"
  ref_count INT DEFAULT 0, last_referenced_at INT
) STRICT;
-- current-belief index (hot path):
CREATE INDEX fn_current ON field_note(subject_entity_id, predicate) WHERE superseded_at IS NULL AND status='active';
-- at most one current value for single-cardinality facts:
CREATE UNIQUE INDEX fn_one_current ON field_note(subject_entity_id, predicate)
  WHERE cardinality='one' AND valid_to IS NULL AND superseded_at IS NULL AND status='active';
CREATE INDEX fn_pressed ON field_note(pressed) WHERE pressed=1 AND superseded_at IS NULL;

-- EPISODES / TRANSCRIPT
session(id, uid, started_at, ended_at, summarized_at, off_record INT, model_provider TEXT, model_id TEXT);
message(id, uid, session_id→session, seq, role, content, client_msg_id TEXT UNIQUE, provider, model_id,
        stop_reason, reported INT, created_at, redacted_at, expires_at);  -- idx(expires_at); off-record turns are never inserted
episode(id, uid, session_id→session, started_at, ended_at, summary TEXT, topics_json, valence INT, importance INT, created_at);

-- OPEN THREADS
open_thread(id, uid, title, kind CHECK(kind IN('event','intention','worry','question')), due_at,
            status CHECK(status IN('open','followed_up','done','dismissed','expired')),
            follow_up_count INT DEFAULT 0, max_follow_ups INT DEFAULT 2, last_followed_up_at,
            source_ref, closed_at, closed_reason);
CREATE INDEX ot_open ON open_thread(due_at) WHERE status IN('open','followed_up');  -- closed threads are unreachable by the hot query

-- ANTI-REPETITION
utterance(id, uid, assistant_msg_uid, kind CHECK(kind IN('question','joke','story','opener','callback','signoff')),
          text, norm_hash BLOB, simhash INT, created_at);        -- ring buffer, keep last 500 (trigger or job)

-- EMBEDDINGS (model-agnostic; one row per owner per model)
embedding(owner_type CHECK(owner_type IN('note','episode','utterance','entity')), owner_id INT, model_id TEXT,
          dim INT, scale REAL, vec_i8 BLOB, bits BLOB, created_at,
          PRIMARY KEY(owner_type, owner_id, model_id)) STRICT, WITHOUT ROWID;

-- FORGETTING
tombstone(id, created_at, scope CHECK(scope IN('note','topic','entity','episode')),
          key_hmac BLOB NOT NULL,       -- HMAC-SHA256(tombstone_key, canonical(subject|predicate|object) or normalized topic)
          sketch BLOB,                  -- optional 1-bit sign sketch of the embedding (48 B for 384-d) for near-dup blocking
          reason TEXT CHECK(reason IN('forget','topic_wipe','strike')));
CREATE INDEX tomb_key ON tombstone(key_hmac);

-- CONSENT (append-only; current state = latest row per kind)
consent_event(id, at, kind TEXT,        -- 'health_data','ai_processing:<provider_id>','proactive_notes','crash_reports','analytics','backup'
              granted INT, policy_version TEXT, copy_hash BLOB, method TEXT, locale TEXT) STRICT;
CREATE INDEX consent_latest ON consent_event(kind, at DESC);

-- AUDIT (append-only, hash-chained, payload purgeable)
audit_log(id, at, actor CHECK(actor IN('user','hollis','extractor','consolidator','system')), action, entity_type,
          entity_uid, payload_json, payload_hash BLOB, prev_hash BLOB, row_hash BLOB) STRICT;
          -- row_hash = H(prev_hash || id || at || actor || action || entity_type || entity_uid || payload_hash)
          -- forget nulls payload_json but keeps payload_hash → chain still verifies, text is gone

-- RECEIPTS ("Why that?")
turn_context(assistant_msg_uid PRIMARY KEY, note_ids_json, episode_ids_json, thread_ids_json,
             persona_version, prompt_hash BLOB, provider, model_id, route);

-- EXTENSION POINT (gamification spec lives elsewhere)
domain_event(id, uid, type TEXT, occurred_at, local_date, payload_json, schema_ver INT) STRICT;  -- append-only
ext_state(ns TEXT, key TEXT, value_json TEXT, updated_at, PRIMARY KEY(ns, key)) STRICT, WITHOUT ROWID;
-- Rule: features (rituals, rings, plants, future brumation) PROJECT from domain_event + ledger; they never mutate ledger rows.
-- No decay columns, no "last_fed_at" penalties anywhere in core tables.

-- OUTBOX (relay requests; idempotent)
outbox(id, client_msg_id UNIQUE, kind, payload_json, attempts, next_attempt_at, created_at);
```

FTS5 (custom migrations):
```sql
CREATE VIRTUAL TABLE fts_note USING fts5(text, object_text, content='field_note', content_rowid='id',
  tokenize='porter unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE fts_episode USING fts5(summary, topics, content='episode', content_rowid='id',
  tokenize='porter unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE fts_entity USING fts5(alias, tokenize='trigram');        -- fuzzy "Mara"/"Marah"
INSERT INTO fts_note(fts_note, rank) VALUES('secure-delete', 1);              -- and for every FTS table
INSERT INTO fts_note(fts_note, rank) VALUES('rank', 'bm25(1.0, 0.5)');
-- + AFTER INSERT/DELETE/UPDATE triggers using the 'delete' command (SQLite FTS5 docs pattern)
```

### 5.2 Bitemporal semantics (operations as single transactions)

| User / system action | Effect |
|---|---|
| Extractor learns a new fact | INSERT version, `ink='pencil'`, `recorded_at=now`, `valid_from` = stated or `now`. **Checked first against tombstones** (`key_hmac` lookup O(log T); optional sketch Hamming ≤ τ, O(T)) and `user_locked` |
| World changed ("Mara moved to Denver in Sep") | Close the old version's **valid time** (`valid_to=Sep`) by inserting a superseding version (old row gets `superseded_at=now, superseded_by=new`), then insert the new fact with `valid_from=Sep`. History stays answerable ("Mara lived in Denver until…") |
| **Amend** (user fixes wording/value) | New version in **transaction time** only (`superseded_at` on old), same `lineage_uid`, `ink='ink'`, `user_locked=1` |
| **Ink** (user confirms pencil) | Update `ink='ink'` in place. This is a status change, not a belief change. Audit row |
| **Press** | `pressed=1`; always injected |
| **Strike** ("that was never true") | All versions of the lineage → `status='struck'`; a tombstone `reason='strike'` blocks re-extraction; text is kept only if the user chooses "keep as struck" (default: purge like Forget) |
| **Forget** | Hard-DELETE every version of the lineage. FTS rows are removed by trigger (with secure-delete). Embedding rows are deleted and the vector slots swap-removed. Episodes whose summary cites it are re-summarized (job). Audit payload is nulled. Tombstone inserted. Then `PRAGMA wal_checkpoint(TRUNCATE)`. With `secure_delete=ON`, freed pages are zeroed |
| Topic wipe | Same as Forget over a candidate set: FTS + vector + entity hits, **shown to the user for confirmation** before deletion |

Queries:
- *Current belief* (hot path): `superseded_at IS NULL AND status='active' AND (valid_to IS NULL OR valid_to > now)`, served by partial index `fn_current`.
- *As Hollis believed at T*: `recorded_at <= T AND (superseded_at IS NULL OR superseded_at > T)`.
- *True in the world at V*: `valid_from <= V AND (valid_to IS NULL OR valid_to > V)`.

### 5.3 Tombstones without leaking content

Plan 03 used an "embedding + hash, no text" tombstone. Dense float embeddings are partially **invertible** (published embedding-inversion attacks; **[UNVERIFIED for MiniLM specifically]**), so storing one recreates a fragment of what the user asked us to forget. Instead:
- `key_hmac = HMAC-SHA256(K_t, canonical(spo))`, where `K_t` is a separate random key in SecureStore. Exact re-extraction is blocked, and the hash is useless without the key (no dictionary attack on short facts).
- Optional `sketch`: the 384-bit sign pattern only (48 bytes), compared by Hamming distance for near-duplicates. It carries far less information than the vector, and it lives inside the encrypted DB. The founder can turn it off (then only exact-match blocking applies, plus an LLM-side "do not re-learn" instruction derived from the *category* of what was forgotten).

### 5.4 Consent ledger and model-agnostic AI

- `ai_processing:<provider_id>` is per provider: Apple 5.1.2(i) requires naming who receives data, and the founder wants trivial LLM swaps. Switching from Claude to another hosted API (or self-hosted) **requires a new consent row** before the first request. On-device models (`provider_id='on_device:*'`) need none, because nothing leaves the phone.
- `copy_hash` proves which exact consent text was shown. The current state is `SELECT … WHERE kind=? ORDER BY at DESC LIMIT 1`: O(log n) via `consent_latest`.
- Export includes the full consent history; full wipe deletes it (there is no account to keep it against).

---

## 6. Retrieval: algorithms, data structures, complexity

### 6.1 Expected sizes (per install)

| Collection | Growth | ~Year 1 | ~Year 3 |
|---|---|---|---|
| Current Field Notes | 2–6/active day after dedup | 1,000–2,000 | 3,000–5,000 |
| Note versions (all) | ~1.5× current | 3,000 | 7,500 |
| Episodes | ~1/session-day | 300 | 1,000 |
| Utterances | ring buffer | 500 | 500 |
| **Searchable vectors (current notes + episodes)** | | **~2k** | **~6k** |

These are product assumptions **[UNVERIFIED]** for the analytics-free product to validate with testers' own exports. They put N firmly in the low thousands. **Design target: N ≤ 20k with headroom.**

### 6.2 In-memory vector index (default `VectorIndex` adapter: `JsQuantizedIndex`)

Data structure (one per collection × model_id):
- `vecs: Int8Array(N·d)`: contiguous, L2-normalized and then scalar-quantized (per-index scale), so cosine ≈ int dot × scale².
- `bits: Uint32Array(N·d/32)`: sign bits (12 words per 384-d vector).
- `rowids: Int32Array(N)`, `slotOf: Map<rowid, slot>`, plus a parallel `Uint8Array` flags (sensitivity class, current/struck) for filter-before-score.
- Delete = **swap-remove**: copy the last slot into the hole, zero the old tail, update the map. O(d) time, no fragmentation, and forgotten vectors are overwritten at once.
- Memory: N·(d + d/8 + 4 + ~1) bytes ≈ **437 B/vector** → 10k ≈ 4.4 MB, 20k ≈ 8.7 MB. Float32 would be 1,536 B/vector (15 MB at 10k).

Query (k = 8 final, k′ = 80 candidates):
1. Hamming prefilter over `bits`: **O(N·d/32)** word XOR+popcount; keep the best k′ in a **bounded max-heap**, **O(N log k′)**.
2. Rescore the k′ candidates with an exact int8 dot: **O(k′·d)**.
3. Total time **O(N·d/32 + N log k′ + k′·d)**; space O(N·d) bytes (as above); extra O(k′).

Brute force without quantization: O(N·d) time with a top-k heap, O(N log k).

### 6.3 Measured cost (proxy) and phone extrapolation

Local benchmark, `C:\tmp\sgbench\b.js` (d=384, Node 24 on the Windows dev box). `--jitless` approximates an interpreter, and **Hermes V1 in RN 0.88 has no JIT** **[V secondary: Software Mansion; benchmark write-up]**:

| N | float32 brute (jitless) | int8 brute (jitless) | 1-bit Hamming (jitless) | sort+rescore 80 (jitless) | float32 brute (V8 JIT) |
|---|---|---|---|---|---|
| 1,000 | 11.0 ms | 9.6 ms | 0.8 ms | 1.2 ms | 1.8 ms |
| 5,000 | 53.2 ms | 43.9 ms | 3.9 ms | 2.2 ms | 2.1 ms |
| 10,000 | 99.2 ms | 88.8 ms | 8.3 ms | 4.7 ms | 4.1 ms |
| 50,000 | 508 ms | 1,375 ms | 150 ms | 61 ms | 33 ms |

(The 50k sort column used a full `Array.sort`; the production heap is O(N log k′).)

Extrapolation to a mid-range Android phone running Hermes is **[UNVERIFIED — spike S-1]**. Assume a 2–4× slower CPU than the dev box:
- **Quantized path (Hamming + rescore) at N=5k: ~12–25 ms; at N=10k: ~25–50 ms.** This fits because retrieval mostly runs in the **post-turn prefetch** (the plan's working-set idea, now on device), not on the send path.
- Pure-JS float32 brute force at 10k: ~200–400 ms. **Not acceptable**, which is why the default stores int8 + bits.
- Native code (sqlite-vec via op-sqlite, or a ~100-line Expo module using Accelerate `vDSP_dotpr` / NEON) at 10k × 384 = 3.84M MACs: **~1–4 ms** **[UNVERIFIED estimate]**. For reference, sqlite-vec's own v0.1.0 benchmark shows brute-force KNN on 1M×128 in tens of ms on desktop **[V author blog]**.

### 6.4 When is an ANN index needed on a phone?

The rule: add ANN only when the **p95 retrieval exceeds the budget (25 ms) on the reference low-end device** with the best brute-force adapter available.

| Adapter | Approx. N where brute force crosses ~25 ms on a phone | Status |
|---|---|---|
| JS float32 | ~1–2k | rejected |
| JS int8 + 1-bit prefilter + rescore | ~5–10k | **default**; covers ~3+ years of a heavy user |
| Native (sqlite-vec flat / NEON kernel), float32 | ~50–100k | adapter, enable if S-1 fails |
| Native 1-bit + rescore | ~500k+ | not needed |

**Conclusion: a single user never needs ANN on device.** Projected N (≤6k at year 3) is 1–2 orders of magnitude below the native crossover. ANN also has costs:
- HNSW is O(N·M) extra memory, O(N log N) build, and updates are awkward.
- **Deletes are usually soft** (tombstoned graph nodes stay until rebuild). That conflicts with the "forget is physical" promise.
- sqlite-vec's IVF/DiskANN only exist in **v0.1.10 alpha** **[V repo]**, and neither RN driver bundles that version.

Revisit only if a feature indexes whole transcripts (N ≈ messages ≈ 50k+/yr). The answer then is to index summaries, not messages.

### 6.5 FTS5 + vector hybrid

1. **Lexical:** `SELECT rowid, bm25(fts_note) FROM fts_note WHERE fts_note MATCH ? ORDER BY rank LIMIT 50`. Cost is about **O(Σ posting-list lengths of the query terms + k log k)**: sublinear in N for selective terms, and worst case O(total tokens) for very common ones. Stop-word-heavy queries should be pre-stripped. FTS5 segment merges are amortized, with `automerge` running in the background.
2. **Semantic:** §6.2, k′=80 → top 50.
3. **Structural:** Pressed notes (always), entity hits (query tokens → `entity_alias` lookup, O(t log A)), due open threads (`ot_open`, O(log n + r)).
4. **Fusion (RRF):** `score = Σ_i 1/(60 + rank_i) + w_r·exp(-Δt/τ) + w_i·importance`. Use a `Map<rowid, score>` over at most 100 candidates: **O(k_lex + k_vec)** to merge and O(k log k) to sort (≈ microseconds).
5. **Filters:** tombstone check O(1) via an in-memory `Set` of `key_hmac`; sensitivity filter (crisis-class notes are excluded unless the safety route asks).
6. **Diversity (optional MMR):** O(k²·d) with k=20 → 150k MACs ≈ 1–3 ms JS. Cheaper: one note per (subject, predicate).
7. Write `turn_context` (receipt): O(1).

**End-to-end send-path budget (on device):**
- query embed with on-device MiniLM: 7 ms on iPhone 17 Pro, 21 ms on OnePlus 12 for ~80 tokens via react-native-executorch XNNPACK **[V RNE 0.9.x benchmark docs]**
- FTS: ~1–5 ms **[UNVERIFIED]**
- vector: 12–25 ms
- fusion: <1 ms

That is **≈ 40–55 ms**, invisible next to the LLM's TTFT. The prefetch after turn N removes most of it from turn N+1.

### 6.6 Anti-repetition (utterance ledger)

- On each assistant message, extract question/joke/story/opener spans and store `norm_hash` (exact) and a 64-bit **SimHash**.
- Pre-generation: inject the last ~200 into the avoid list. That is O(1) because it is a ring buffer read.
- Post-generation (proactive notes only; non-streamed): SimHash Hamming ≤ 3 over ≤500 rows (**O(500)**, popcount on a 64-bit value split into two 32-bit halves in JS ≈ µs). Then an embedding cosine >0.9 check against the same ≤500 (500×384 int8 = 192k MACs ≈ 2–4 ms JS).

### 6.7 Other hot paths

| Path | Algorithm | Complexity |
|---|---|---|
| Hollis reads the last dose / cycle day | `dose_log` index `(regimen_id, taken_at DESC) LIMIT 1` | O(log n) |
| Week Dial / "Hollis noticed" (≥3 cycles) | SQL window functions grouped by `cycle_day` over the last k cycles, using index range scans on `local_date` | O(m log m), m = rows in window (hundreds) |
| Open threads due | partial index `ot_open` | O(log n + r) |
| Current notes for subject | partial index `fn_current` | O(log n + r) |
| Retention (90-day transcripts) | `DELETE FROM message WHERE expires_at < ?` via `idx(expires_at)`, batched 500/txn on app foreground/background task | O(d log n) per batch |
| Startup index load | stream `embedding` rows into the typed arrays, after first paint | O(N·d) bytes read, ~4 MB at 10k |
| Re-embed on model swap | resumable job: cursor in `meta`, batch 32, dual-read (old model answers until the new coverage is 100%) | O(N) embeds, background only |

---

## 7. Ports and adapters (storage side of "make it an easy adapter")

```
packages/core/src/ports/
  SqlDriver        // open(name, key) → Result<Db, StorageError>; tx(fn); adapters: ExpoSqliteDriver (default), OpSqliteDriver
  KeyVault         // getOrCreateDek(), rotate(), destroy(); adapter: SecureStoreKeyVault
  VectorIndex      // upsert(id, vec), remove(id), topK(q, k, filter); adapters: JsQuantizedIndex (default), SqliteVecIndex, NativeKernelIndex
  FullTextIndex    // search(q, k); adapter: Fts5Index
  Embedder         // embed(texts) → {modelId, dim, vectors}; adapters: ExecuTorchMiniLM (default, on-device), RelayEmbedder (hosted)
  MemoryRepository // domain operations (learn, amend, ink, press, strike, forget, topicWipe, asOf) — pure domain over the ports above
  ConsentRepository, AuditLog, Clock, IdGen
```

- Every adapter returns `Result<T, StorageError>`. Exceptions are caught **only** at the adapter boundary.
- `StorageError` taxonomy:
  - `CipherUnavailable` (fatal; never write plaintext)
  - `WrongKeyOrCorrupt` (SQLITE_NOTADB)
  - `DeviceLocked`
  - `KeyMissing` / `KeyInvalidated`
  - `MigrationFailed{from,to}`
  - `DiskFull` (SQLITE_FULL)
  - `Busy` (SQLITE_BUSY, retry with jittered backoff ×3)
  - `Constraint{name}`
  - `TombstoneBlocked` (expected, not an error to the user)
  - `Unknown{code}`
- Logs carry the code and table name only, **never** row content (privacy canary).
- The ESLint boundary rule is that only `packages/storage-*` may import `expo-sqlite` / `op-sqlite` / `expo-secure-store`. Domain packages import ports only.
- Model-agnostic link: `embedding.model_id`, `message.provider/model_id`, `turn_context.provider/model_id` and `consent_event.kind='ai_processing:<provider>'` keep every stored artifact attributable to the model that produced it. Swaps are then data-safe and auditable.

---

## 8. Parity check: local vs. the original cloud plan

| Capability | Original (Supabase) | Local-first | Parity? |
|---|---|---|---|
| Fact store, bitemporal | Postgres | SQLite (same model, + transaction time) | **Better** (adds as-of queries) |
| Hybrid search | pgvector exact + tsvector, gte-small 384-d | int8/bit brute force + FTS5 bm25, MiniLM-L6 384-d on device | **Equal** class of embedder (both small 384-d English models); exact search in both. **[UNVERIFIED]**: the recall eval must show ≥ parity (W6 memory suite ≥90%) |
| Extraction / consolidation | pgmq worker + LLM | on-device job queue (outbox) + LLM via stateless relay; runs post-turn and in BG tasks | Equal quality (same LLM); timing depends on the app being opened or BG task scheduling. Nightly batch becomes "on next open / BG refresh". **Trade-off:** no 50% Batch API discount (UNVERIFIED for relay design; owned by the relay/LLM research) |
| Latency | 1 RPC + edge CPU limits | local reads ≈ ms; no `get_chat_context` RTT | **Better** |
| Privacy | server-side encrypted columns | nothing at rest off-device; ciphertext only | **Better** |
| Multi-device | free via account | none in v1; user-owned E2E backup/restore | **Worse, accepted** by the founder's no-accounts rule |
| Data loss risk | server backups/PITR | device loss = data loss unless the user enables backup | **Worse**. Mitigate with a gentle, non-guilt backup prompt after week 1 and a monthly reminder (opt-out) |

---

## 9. Spikes and CI gates (for M0 / W2)

| ID | What | Pass criterion |
|---|---|---|
| S-1 | Run `JsQuantizedIndex` on the reference low-end Android (e.g. a ~$150 2024–25 device) + iPhone (EAS build) at N = 2k/5k/10k/20k | p95 ≤ 25 ms at 10k; otherwise enable `NativeKernelIndex` or the op-sqlite + sqlite-vec adapter |
| S-2 | expo-sqlite SQLCipher on Android release + iOS: `cipher_version` non-null, wrong key → `WrongKeyOrCorrupt`, raw key open time | open < 50 ms cold |
| S-3 | op-sqlite fallback build with `expo-updates` (`useThirdPartySQLitePod`) + sqlcipher + sqliteVec + fts5; raw `x'…'` key accepted | both platforms build, OTA works |
| S-4 | iOS background task opening the DB while locked (after first unlock) | succeeds with class C + AFTER_FIRST_UNLOCK key |
| S-5 | Forget-is-physical test: insert a canary string, forget, checkpoint, then scan the decrypted DB pages (`sqlcipher_export` to plaintext in a test build) for the canary | 0 hits (FTS secure-delete + secure_delete verified) |
| S-6 | Android D2D / backup: `adb shell bmgr backupnow` and a D2D transfer emulation with dataExtractionRules | no app data transferred |
| CI | **16 KB gate:** unzip the release AAB/APK, ELF-parse every `.so`, fail if any LOAD `p_align < 0x4000` (the Python snippet in this research is ~15 lines) | green |
| CI | Migration matrix: fixture DB per shipped `schema_version` → migrate → schema snapshot + invariants (`fn_one_current` unique, no orphan embeddings) | green |
| CI | Privacy canary: storage logs/errors contain no row content | green |

---

## 10. Sources

Verified today (fetched or inspected):
- Expo SQLite docs (SDK 58, recommended `~58.0.18`; `useSQLCipher`, `enableFTS`, `withSQLiteVecExtension`, `PRAGMA key` no-op warning, `cipher_version` guard, Drizzle integration): https://docs.expo.dev/versions/latest/sdk/sqlite/
- expo-sqlite npm tarball 58.0.18 (podspec/gradle/vendored SQLite 3.53.3, SQLCipher 4.17.0, OpenSSL 3.3.2-1, no `vec.xcframework`, `vec.so` 4 KB aligned): https://registry.npmjs.org/expo-sqlite
- expo/expo#43455 (iOS vec.xcframework missing): https://github.com/expo/expo/issues/43455
- expo/expo#51329 (vec.so not 16 KB aligned): https://github.com/expo/expo/issues/51329
- expo/expo#51975 (SQLCipher OpenSSL 3.3.2 unsupported): https://github.com/expo/expo/issues/51975
- expo/expo#51757 (PRAGMA key silent no-op; closed with docs): https://github.com/expo/expo/issues/51757
- expo/expo PR #30824 (custom SQLite/SQLCipher, symbol renaming): https://github.com/expo/expo/pull/30824
- op-sqlite installation/config docs: https://op-engineering.github.io/op-sqlite/docs/installation and https://github.com/OP-Engineering/op-sqlite/blob/main/docs/docs/installation.md
- op-sqlite API (`encryptionKey`, single connection): https://github.com/op-engineering/op-sqlite/blob/main/docs/docs/api.md
- op-sqlite npm tarball 19.0.7 (SQLCipher 4.19.0, SQLite 3.53.4, OpenSSL 3.6.2-3 Android / OpenSSL-Universal iOS, `libsqlite_vec.so` 16 KB aligned): https://registry.npmjs.org/@op-engineering/op-sqlite
- expo-updates 58.0.23 podspec (`expo.updates.useThirdPartySQLitePod`): https://registry.npmjs.org/expo-updates
- sqlite-vec docs (vec0, metadata/partition/aux columns, cosine, binary quantization + rescore): https://alexgarcia.xyz/sqlite-vec/features/vec0.html, https://alexgarcia.xyz/sqlite-vec/features/knn.html, https://github.com/asg017/sqlite-vec/blob/main/site/guides/binary-quant.md
- sqlite-vec releases (v0.1.10-alpha.4, IVF/DiskANN in alpha; repo last pushed 2026-05-18): https://github.com/asg017/sqlite-vec/releases
- sqlite-vec PR #254 (16 KB pages, open): https://github.com/asg017/sqlite-vec/pull/254
- sqlite-vec v0.1.0 benchmark post: https://alexgarcia.xyz/blog/2024/sqlite-vec-stable-release/index.html
- SQLite FTS5 (secure-delete, external content triggers, delete command, rank/bm25): https://www.sqlite.org/fts5.html
- SQLCipher API (raw key syntax, rekey): https://www.zetetic.net/sqlcipher/sqlcipher-api/
- OpenSSL release strategy (supported: 4.1, 4.0, 3.5 LTS until 2030-04-08): https://openssl-library.org/policies/releasestrat/index.html
- ronickg OpenSSL Android artifacts (3.6.2-3 latest, no 3.5): https://repo.maven.apache.org/maven2/io/github/ronickg/openssl/maven-metadata.xml
- Drizzle docs (op-sqlite + expo-sqlite connect, `driver: 'expo'`, `useMigrations`, `--custom` migrations): https://orm.drizzle.team/docs/connect-op-sqlite, https://orm.drizzle.team/docs/connect-expo-sqlite, https://orm.drizzle.team/docs/kit-custom-migrations
- npm versions: drizzle-orm 0.45.4 / 1.0.0-beta.22; drizzle-kit 0.31.11; expo-secure-store 58.0.3; react-native-executorch 0.11.1; react-native-mmkv 4.3.2 (registry.npmjs.org)
- expo-secure-store docs (Keystore/Keychain, uninstall persistence on iOS, biometric invalidation, `configureAndroidBackup`, accessibility constants, 2048-byte note): https://docs.expo.dev/versions/latest/sdk/securestore/
- expo-local-authentication docs: https://docs.expo.dev/versions/latest/sdk/local-authentication/
- expo-crypto docs (`getRandomBytes`, `getRandomValues`): https://docs.expo.dev/versions/latest/sdk/crypto/
- Expo app config (`android.allowBackup`, `ios.entitlements`): https://docs.expo.dev/versions/latest/config/app/
- Android 16 KB page sizes (Play blocks non-compliant updates from 1 Feb 2027): https://developer.android.com/guide/practices/page-sizes
- react-native-executorch text embeddings and benchmarks: https://docs.swmansion.com/react-native-executorch/docs/0.9.x/benchmarks/inference-time, https://docs.swmansion.com/react-native-executorch/docs/0.9.x/benchmarks/model-size, https://github.com/software-mansion/react-native-executorch/pull/1465

Secondary / partly verified:
- Android D2D vs allowBackup (quotes of the Android 12 behaviour-change page): https://github.com/abhishekdubey331/blurt/issues/75, https://appforshare.io/blog/android-allowbackup-security, https://developer.android.com/about/versions/12/behavior-changes-12 (not fetched directly)
- iOS data protection and SQLite (Apple forums): https://developer.apple.com/forums/thread/718416, https://developer.apple.com/forums/thread/95757, entitlement page https://developer.apple.com/documentation/bundleresources/entitlements/com_apple_developer_default-data-protection (not fetched directly)
- Hermes V1 has no JIT: https://blog.swmansion.com/welcoming-the-next-generation-of-hermes-67ab5679e184; Hermes TypedArray regression: https://github.com/meta/hermes/issues/2215
- SQLCipher + sqlite-vec app crash (packaging): https://github.com/icodesign/orbis/issues/26

Local measurement: `C:\tmp\sgbench\b.js` (results in §6.3).
