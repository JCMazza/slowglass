/**
 * The signed static `/v1/config` document (06 §4.5, §5.1). Served as a static asset (the Worker does not
 * run). Route overrides may only reorder or disable chain entries, never add a model; the device and
 * relay both verify the signature (Ed25519, key pinned in the app) before use.
 */
import * as z from 'zod';
import { ModelKey } from '../ids';
import { ROUTE_IDS } from '../routes/routes';

export const RouteOverride = z
  .strictObject({
    route: z.enum(ROUTE_IDS),
    /** A subset of the route's locked chain, in the new order. Entries not listed are disabled. */
    order: z.array(ModelKey).max(5).readonly(),
  })
  .readonly();
export type RouteOverride = z.infer<typeof RouteOverride>;

export const RemoteConfig = z
  .strictObject({
    v: z.literal(1),
    issuedAt: z.int().nonnegative(),
    minSupportedVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    killSwitches: z.record(z.string().regex(/^[a-z0-9_]{2,48}$/), z.boolean()),
    routeOverrides: z.array(RouteOverride).max(32).readonly(),
    personaNotices: z
      .array(
        z
          .strictObject({
            personaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
            effectiveAt: z.int().nonnegative(),
            noticeKey: z.string().regex(/^[a-z0-9_.]{2,64}$/),
          })
          .readonly(),
      )
      .max(8)
      .readonly(),
  })
  .readonly();
export type RemoteConfig = z.infer<typeof RemoteConfig>;

/** The envelope: the exact UTF-8 bytes of `payload` are signed. */
export const SignedConfig = z
  .strictObject({
    payload: z.string().max(64 * 1024),
    sig: z.base64url().min(80).max(100),
    keyId: z.string().regex(/^[a-z0-9-]{2,32}$/),
  })
  .readonly();
export type SignedConfig = z.infer<typeof SignedConfig>;
