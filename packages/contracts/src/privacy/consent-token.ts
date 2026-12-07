/**
 * The ConsentToken brand (privacy spec §6.1). A cloud call cannot compile without one (STANDARDS §0 rule 7).
 * Only packages/privacy/src/consent.ts may construct it; a CI grep test enforces that. No schema is
 * exported on purpose: a token is never parsed from untrusted input.
 */
import type { ConsentKey } from './purpose';

declare const consentBrand: unique symbol;
export type ConsentToken = {
  readonly [consentBrand]: true;
  readonly key: ConsentKey;
  readonly noticeVersion: string;
};

declare const consentFreeBrand: unique symbol;
/** For the two content-free or user-confirmed paths (report, crisis tally) that do not need C2 (§6.3). */
export type ConsentFreeToken = { readonly [consentFreeBrand]: true; readonly path: 'report' | 'tally' };
