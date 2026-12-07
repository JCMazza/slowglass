/**
 * The frozen RelayRoutes contract (06 §5.1). The privacy spec and the policy use these names.
 * There is no public /v1/classify: the L2 classifier is a subrequest inside /v1/turn.
 * Credentials never travel in a URL (report receipts go in a POST body).
 */
import * as z from 'zod';

/** One-shot anonymous proof (iOS DeviceCheck token or Play Integrity standard token), verified then discarded. */
export const AnonProof = z
  .strictObject({
    platform: z.enum(['ios-devicecheck', 'android-play-integrity']),
    token: z.string().min(16).max(16_384),
  })
  .readonly();
export type AnonProof = z.infer<typeof AnonProof>;

export type RelayAuth =
  | 'none'
  | 'attestation'
  | 'assertion'
  | 'session-token'
  | 'session-or-anon-proof'
  | 'receipt-in-body'
  | 'anon-proof';
export type RelayServedBy = 'worker' | 'static-asset';

export interface RelayRouteSpec {
  readonly method: 'GET' | 'POST';
  readonly path: `/${string}`;
  readonly auth: RelayAuth;
  readonly servedBy: RelayServedBy;
  /** Durable Object calls on the happy path (06 §5.1, §5.7). */
  readonly doCalls: number;
  /** Workers Rate Limiting binding (best-effort pre-filter) applies. */
  readonly rateLimitBinding: boolean;
}

export const RELAY_ROUTES = {
  challenge: {
    method: 'GET',
    path: '/v1/challenge',
    auth: 'none',
    servedBy: 'worker',
    doCalls: 0,
    rateLimitBinding: true,
  },
  register: {
    method: 'POST',
    path: '/v1/register',
    auth: 'attestation',
    servedBy: 'worker',
    doCalls: 1,
    rateLimitBinding: true,
  },
  refresh: {
    method: 'POST',
    path: '/v1/refresh',
    auth: 'assertion',
    servedBy: 'worker',
    doCalls: 2,
    rateLimitBinding: false,
  },
  turn: {
    method: 'POST',
    path: '/v1/turn',
    auth: 'session-token',
    servedBy: 'worker',
    doCalls: 1,
    rateLimitBinding: false,
  },
  embed: {
    method: 'POST',
    path: '/v1/embed',
    auth: 'session-token',
    servedBy: 'worker',
    doCalls: 1,
    rateLimitBinding: false,
  },
  reports: {
    method: 'POST',
    path: '/v1/reports',
    auth: 'session-or-anon-proof',
    servedBy: 'worker',
    doCalls: 1,
    rateLimitBinding: false,
  },
  reportsDelete: {
    method: 'POST',
    path: '/v1/reports/delete',
    auth: 'receipt-in-body',
    servedBy: 'worker',
    doCalls: 1,
    rateLimitBinding: false,
  },
  tally: {
    method: 'POST',
    path: '/v1/tally',
    auth: 'anon-proof',
    servedBy: 'worker',
    doCalls: 1,
    rateLimitBinding: false,
  },
  forgetDevice: {
    method: 'POST',
    path: '/v1/forget-device',
    auth: 'session-token',
    servedBy: 'worker',
    doCalls: 2,
    rateLimitBinding: false,
  },
  config: {
    method: 'GET',
    path: '/v1/config',
    auth: 'none',
    servedBy: 'static-asset',
    doCalls: 0,
    rateLimitBinding: false,
  },
  health: {
    method: 'GET',
    path: '/v1/health',
    auth: 'none',
    servedBy: 'static-asset',
    doCalls: 0,
    rateLimitBinding: false,
  },
} as const satisfies Record<string, RelayRouteSpec>;
export type RelayRouteName = keyof typeof RELAY_ROUTES;

/**
 * `session-token` routes: the install token travels as `Authorization: Bearer <token>` (SPEC-006
 * SG-LIMIT-016). One constant for the relay gate and the device client; never a URL parameter.
 */
export const INSTALL_TOKEN_HEADER = 'authorization';
export const INSTALL_TOKEN_SCHEME = 'Bearer';

/**
 * Dev-only route (SPEC-005 SG-RELAY-038/039): mints a probation install token for `wrangler dev`. Not part of
 * RELAY_ROUTES: it answers 404 unless ENVIRONMENT is `dev` and the request host is a loopback address.
 */
export const RELAY_DEV_INSTALL_TOKEN_PATH = '/v1/dev/install-token';

/** POST /v1/reports/delete: the 128-bit receipt code travels in the body, never in the URL. */
export const ReportDeleteRequest = z
  .strictObject({ receipt: z.string().regex(/^[A-Za-z0-9_-]{22}$/) })
  .readonly();
export type ReportDeleteRequest = z.infer<typeof ReportDeleteRequest>;

/** POST /v1/tally: crisis-referral count, verified anonymous proof, then discarded (06 §5.1). */
export const TallyRequest = z
  .strictObject({
    day: z.iso.date(),
    count: z.int().min(0).max(20),
    proof: AnonProof,
  })
  .readonly();
export type TallyRequest = z.infer<typeof TallyRequest>;
