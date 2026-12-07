/**
 * Device adapter for `attest` (owner W5): the anonymous install identity the relay admits requests on.
 * No account, no sign-in: `createInstallTokenSource` registers on first use and refreshes silently, and
 * `withInstallToken` puts the token on relay requests (SPEC-006 SG-LIMIT-034..037). App Attest and Play
 * Integrity evidence (W5-S2) is added behind the same interface. Vendor SDKs are imported only inside this
 * folder.
 */
export const CAPABILITY = 'attest' as const;

export {
  createMemoryInstallTokenStore,
  StoredInstallToken,
  type InstallTokenStore,
} from './install-token-store';
export {
  createInstallTokenSource,
  REFRESH_AT_FRACTION,
  REGISTER_MIN_INTERVAL_MS,
  type IdentityFetch,
  type IdentityInit,
  type IdentityResponse,
  type InstallTokenDeps,
  type InstallTokenError,
  type InstallTokenSource,
  type TokenRejection,
} from './install-token-source';
export {
  INSTALL_TOKEN_PENDING,
  withInstallToken,
  type TokenFetch,
  type TokenFetchInit,
  type TokenFetchResponse,
} from './with-install-token';
