# key-escrow (local Expo module)

Owner: W2. Spec: `docs/specs/016-backup-key-escrow.md` (SPEC-016 lite). Port: `packages/core/src/ports/key-escrow.ts`. JS adapter: `apps/mobile/src/platform/key-escrow`.

This module stores small secrets under a label: the backup key BK today, and later the household id and the erase tombstone. They live in the platform's end-to-end encrypted key sync, so a new phone can open a Keepsake without the Spare Key.

Expo autolinking finds the module because it sits in `apps/mobile/modules/`. No package.json is needed, and the module name is the folder name.

## API (`requireOptionalNativeModule('KeyEscrow')`)

| Function | Returns | Notes |
|---|---|---|
| `isEndToEndEncryptionAvailable()` | `boolean` | Android: Block Store's own check (needs a screen lock and a Google account). iOS: always `true` (see below). |
| `store(label, hex, backupToCloud)` | `null` | `label` matches `^[a-z][a-z0-9-]{0,31}$`. `hex` is 1–1024 bytes as lowercase hex. The JS port never stores unless E2E is `true`. |
| `retrieve(label)` | `string \| null` | Lowercase hex, or `null` if the label has no value. |
| `remove(label)` | `boolean` | Whether something was deleted. |

The module never logs values and never puts them into an error. The error codes are:

| Code | Meaning | Adapter maps it to |
|---|---|---|
| `ERR_ESCROW_UNAVAILABLE` | No Google Play services or Block Store (Android only) | `platform/NotSupported` |
| `ERR_ESCROW_INPUT` | Bad label or value | `storage/KeyInvalidated` |
| `ERR_ESCROW_IO` | A Block Store task or Keychain call failed. Only the cause class or OSStatus is kept. | `storage/DeviceLocked` (interim for "unknown") |

## Android: Google Block Store

- Uses `com.google.android.gms:play-services-auth-blockstore:16.4.0`, the latest on Google Maven on 2026-12-07, together with `play-services-base:18.5.0`. Both are under the Android Software Development Kit License, Google Play services terms.
- Values with `backupToCloud = true` go to the user's Google cloud backup only if Block Store reports E2E encryption.
- The dev drill uses `backupToCloud = false` (local only), which works on an emulator with no screen lock.

## iOS: iCloud Keychain (UNVERIFIED)

The Swift has **not been compiled**: this is a Windows machine and there is no Mac. It must be built and run on an iPhone before it ships.

- Each label is one generic-password item under service `com.jcmazza.slowglass.escrow`.
- Items use `kSecAttrSynchronizable` = `backupToCloud` and `kSecAttrAccessibleAfterFirstUnlock`.
- iCloud Keychain sync is always end-to-end encrypted. Apps cannot ask whether the user turned it on, so `isEndToEndEncryptionAvailable` returns `true`. If sync is off, the item stays on this device.

## Testing

- Unit tests (fake native module, plus static checks on the Kotlin and Swift sources): `pnpm -C apps/mobile exec jest src/platform/key-escrow`.
- Device: `runEscrowDrill('android')` from `apps/mobile/src/platform/key-escrow`, dev builds only. It round-trips random bytes in the `drill` slot and checks that the port refuses to store without E2E.
