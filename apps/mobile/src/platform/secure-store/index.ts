/** Device KeyVault adapter: expo-secure-store + expo-crypto (06 §6.2). Owner: W2 (seeded by M0). */
export {
  createSecureStoreKeyVault,
  KEY_BYTES,
  mapSecureStoreError,
  writeMalformedDrillKey,
  type KeyVaultOptions,
} from './secure-store-key-vault';
/** The anonymous install token's slot (SPEC-006 SG-LIMIT-043); the record schema belongs to platform/attest. */
export {
  createSecureInstallTokenStore,
  INSTALL_TOKEN_SLOT,
  type SecureInstallTokenStore,
} from './install-token-store';
