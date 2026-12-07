/** Device KeyVault adapter: expo-secure-store + expo-crypto (06 §6.2). Owner: W2 (seeded by M0). */
export {
  createSecureStoreKeyVault,
  KEY_BYTES,
  mapSecureStoreError,
  writeMalformedDrillKey,
  type KeyVaultOptions,
} from './secure-store-key-vault';
