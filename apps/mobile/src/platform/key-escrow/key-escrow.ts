/**
 * KeyEscrow adapters (06 §6.2, SPEC-016 lite) over the local Expo module `apps/mobile/modules/key-escrow`:
 * Android Block Store, iOS iCloud Keychain (UNVERIFIED, no Mac). If the native module is absent (it missed a
 * build, or a platform without it) the `none` adapter is used and restore needs the Spare Key. Owner: W2.
 *
 * - Never stores unless escrow is end-to-end encrypted (SG-BACKUP-002).
 * - Every native answer is validated with zod (boundary `native`); values cross the bridge as hex.
 * - Errors keep only the class of failure, never key bytes.
 */
import * as z from 'zod';
import {
  err,
  fromPromise,
  ok,
  parseAt,
  type AsyncResult,
  type KeyEscrow,
  type PlatformError,
  type StorageError,
} from '@slowglass/core';
import { UNKNOWN_KEYSTORE_INTERIM } from '@slowglass/storage';
import { fromHex, toHex } from '../../shared/lib/hex';

/** The surface of the native module `KeyEscrow` (Kotlin and Swift define the same four functions). */
export interface KeyEscrowNative {
  isEndToEndEncryptionAvailable(): Promise<unknown>;
  store(label: string, hex: string, backupToCloud: boolean): Promise<unknown>;
  retrieve(label: string): Promise<unknown>;
  remove(label: string): Promise<unknown>;
}

/**
 * Slots the app may escrow. The core port uses `bk`; household id and the erase tombstone (SG-ERS-007) are
 * proposed port additions; `drill` is the dev drill's throwaway slot.
 */
export const ESCROW_LABELS = ['bk', 'household', 'erased', 'drill'] as const;
export type EscrowLabel = (typeof ESCROW_LABELS)[number];

export const BK_BYTES = 32;
const HexOrNull = z
  .string()
  .regex(/^(?:[0-9a-f]{2})+$/u)
  .nullable();

type EscrowError = PlatformError | StorageError;

/** ERR_ESCROW_UNAVAILABLE → the feature is not there (FEAT-01, silent); anything else is retried later. */
export function mapEscrowError(cause: unknown): EscrowError {
  const code = typeof cause === 'object' && cause !== null && 'code' in cause ? cause.code : undefined;
  if (code === 'ERR_ESCROW_UNAVAILABLE') return { kind: 'platform', code: 'NotSupported', cause };
  if (code === 'ERR_ESCROW_INPUT') return { kind: 'storage', code: 'KeyInvalidated', cause };
  return { kind: 'storage', code: UNKNOWN_KEYSTORE_INTERIM, cause };
}

const nativeShapeError = (): EscrowError => ({ kind: 'platform', code: 'NativeModuleMissing' });

/** The escrow operations by label (the port fixes the label to `bk`). */
export interface LabelledEscrow {
  isE2EAvailable(): AsyncResult<boolean, PlatformError>;
  store(
    label: EscrowLabel,
    bytes: Uint8Array,
    opts?: { readonly localOnly?: true },
  ): AsyncResult<undefined, EscrowError>;
  retrieve(label: EscrowLabel): AsyncResult<Uint8Array | null, EscrowError>;
  destroy(label: EscrowLabel): AsyncResult<undefined, EscrowError>;
}

export function createLabelledEscrow(native: KeyEscrowNative): LabelledEscrow {
  const isE2EAvailable = async (): AsyncResult<boolean, PlatformError> => {
    const r = await fromPromise(() => native.isEndToEndEncryptionAvailable(), mapEscrowError);
    if (!r.ok) return err(r.error.kind === 'platform' ? r.error : { kind: 'platform', code: 'NotSupported' });
    return typeof r.value === 'boolean'
      ? ok(r.value)
      : err({ kind: 'platform', code: 'NativeModuleMissing' });
  };
  return {
    isE2EAvailable,
    async store(label, bytes, opts) {
      // `localOnly` exists for the dev drill (emulators have no screen lock, so no E2E); the app never sets it.
      if (opts?.localOnly !== true) {
        const e2e = await isE2EAvailable();
        if (!e2e.ok) return e2e;
        if (!e2e.value) return err({ kind: 'platform', code: 'NotSupported' });
      }
      const r = await fromPromise(
        () => native.store(label, toHex(bytes), opts?.localOnly !== true),
        mapEscrowError,
      );
      return r.ok ? ok(undefined) : r;
    },
    async retrieve(label) {
      const r = await fromPromise(() => native.retrieve(label), mapEscrowError);
      if (!r.ok) return r;
      const parsed = parseAt(HexOrNull, r.value ?? null, 'native');
      if (!parsed.ok) return err(nativeShapeError());
      if (parsed.value === null) return ok(null);
      const bytes = fromHex(parsed.value, parsed.value.length / 2);
      return bytes === null ? err(nativeShapeError()) : ok(bytes);
    },
    async destroy(label) {
      const r = await fromPromise(() => native.remove(label), mapEscrowError);
      return r.ok ? ok(undefined) : r;
    },
  };
}

/** The core KeyEscrow port: the backup key BK in the `bk` slot, 32 bytes. */
export function createKeyEscrow(native: KeyEscrowNative | null, os: 'ios' | 'android' | 'other'): KeyEscrow {
  if (native === null || os === 'other') return NONE_ESCROW;
  const inner = createLabelledEscrow(native);
  return {
    kind: os === 'ios' ? 'icloud-keychain' : 'block-store',
    isE2EAvailable: () => inner.isE2EAvailable(),
    store: (bk) =>
      bk.length === BK_BYTES
        ? inner.store('bk', bk)
        : Promise.resolve(err({ kind: 'storage', code: 'KeyInvalidated' })),
    async retrieve() {
      const r = await inner.retrieve('bk');
      if (!r.ok || r.value === null) return r;
      return r.value.length === BK_BYTES ? r : err({ kind: 'storage', code: 'KeyInvalidated' });
    },
    destroy: () => inner.destroy('bk'),
  };
}

/** No escrow on this device: nothing is stored, restore on a new phone uses the Spare Key. */
export const NONE_ESCROW: KeyEscrow = Object.freeze({
  kind: 'none',
  isE2EAvailable: () => Promise.resolve(ok(false)),
  store: () => Promise.resolve(err<PlatformError>({ kind: 'platform', code: 'NotSupported' })),
  retrieve: () => Promise.resolve(ok(null)),
  destroy: () => Promise.resolve(ok(undefined)),
});
