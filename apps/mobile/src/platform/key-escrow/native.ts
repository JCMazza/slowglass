/**
 * Loads the local Expo module `KeyEscrow` (apps/mobile/modules/key-escrow) if this binary has it. Boundary
 * file: the only place that touches the native object. Owner: W2.
 */
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type { KeyEscrow } from '@slowglass/core';
import { createKeyEscrow, type KeyEscrowNative } from './key-escrow';

const FUNCTIONS = ['isEndToEndEncryptionAvailable', 'store', 'retrieve', 'remove'] as const;

export function isKeyEscrowNative(mod: unknown): mod is KeyEscrowNative {
  return (
    typeof mod === 'object' &&
    mod !== null &&
    FUNCTIONS.every((f) => typeof Reflect.get(mod, f) === 'function')
  );
}

/** The module, or null when the binary lacks it or it does not have the expected functions. */
export function loadKeyEscrowNative(): KeyEscrowNative | null {
  const mod: unknown = requireOptionalNativeModule('KeyEscrow');
  return isKeyEscrowNative(mod) ? mod : null;
}

const osOf = (os: string): 'ios' | 'android' | 'other' => (os === 'ios' || os === 'android' ? os : 'other');

/** The device KeyEscrow for the composition root (proposed wiring; until then nothing imports escrow). */
export function createDeviceKeyEscrow(): KeyEscrow {
  return createKeyEscrow(loadKeyEscrowNative(), osOf(Platform.OS));
}
