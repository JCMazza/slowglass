/**
 * Device adapter for the KeyEscrow port (06 §6.2, SPEC-016 lite) over the local Expo module
 * `apps/mobile/modules/key-escrow` (Android Block Store; iOS iCloud Keychain, UNVERIFIED). Owner: W2.
 */
export const CAPABILITY = 'key-escrow' as const;
export {
  BK_BYTES,
  createKeyEscrow,
  createLabelledEscrow,
  ESCROW_LABELS,
  mapEscrowError,
  NONE_ESCROW,
  type EscrowLabel,
  type KeyEscrowNative,
  type LabelledEscrow,
} from './key-escrow';
export { createDeviceKeyEscrow, isKeyEscrowNative, loadKeyEscrowNative } from './native';
/** Dev builds only (proposed dev-gallery button). */
export { runEscrowDrill } from './dev-drill';
