/**
 * Privacy inventory schema (SPEC-029 SG-PRIV-001; privacy spec SG-LBL-001). `privacy/inventory.yaml` is
 * the single source for the store answers and the policy recipient table. YAML is parsed by callers;
 * this package stays pure and validates the parsed value.
 */
import * as z from 'zod';
import {
  APPLE_DATA_TYPES,
  APPLE_PURPOSES,
  PLAY_DATA_TYPES,
  PLAY_PURPOSES,
  STORE_LOCATIONS,
} from './store-types';

const Id = z.string().regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/);
const Text = z.string().trim().min(1);

export const InventoryRecipient = z.strictObject({
  id: Id,
  legalName: Text,
  /** processor: acts on our behalf under a DPA; self: Slowglass; platform: the OS or store vendor;
   * independent-source: a public metadata source that receives only a query. */
  role: z.enum(['processor', 'self', 'platform', 'independent-source']),
  purpose: Text,
  location: z.enum(['us', 'eu', 'other']),
  /** Plain-language retention as shown in the policy table. */
  retention: Text,
  status: z.enum(['v1', 'planned']),
  /** Required unless `role` is `self` (this policy is our own). */
  policyUrl: z.url({ protocol: /^https$/ }).optional(),
});
export type InventoryRecipient = z.infer<typeof InventoryRecipient>;

export const Store = z.strictObject({
  where: z.enum(STORE_LOCATIONS),
  /** Required when `where` is `recipient`. */
  recipient: Id.optional(),
  retention: Text,
});
export type Store = z.infer<typeof Store>;

export const AppleDeclaration = z.strictObject({
  type: z.enum(APPLE_DATA_TYPES),
  linked: z.boolean(),
  tracking: z.boolean(),
  purposes: z.array(z.enum(APPLE_PURPOSES)).min(1),
});
export type AppleDeclaration = z.infer<typeof AppleDeclaration>;

export const PlayDeclaration = z.strictObject({
  type: z.enum(PLAY_DATA_TYPES),
  shared: z.boolean(),
  ephemeral: z.boolean(),
  optional: z.boolean(),
  purposes: z.array(z.enum(PLAY_PURPOSES)).min(1),
});
export type PlayDeclaration = z.infer<typeof PlayDeclaration>;

export const Consent = z.strictObject({
  /** consent: a ConsentKey must be granted; essential: needed for the app to work at all;
   * user-action: sent only when the person taps a button for it (for example Report). */
  basis: z.enum(['consent', 'essential', 'user-action']),
  /** `${purpose}:${recipientId|-}`; required when basis is `consent`. */
  keys: z.array(z.string().regex(/^[a-z0-9.]+:(?:-|[a-z0-9-]+)$/)).default([]),
});
export type Consent = z.infer<typeof Consent>;

export const InventoryItem = z.strictObject({
  id: Id,
  name: Text,
  description: Text,
  status: z.enum(['v1', 'planned']),
  /** A Life Chapter id (SPEC-027) when the item exists only while that chapter is on. */
  chapter: Id.optional(),
  purpose: Text,
  stores: z.array(Store).min(1),
  recipients: z.array(Id).default([]),
  consent: Consent,
  apple: AppleDeclaration.nullable(),
  play: PlayDeclaration.nullable(),
  note: Text.optional(),
});
export type InventoryItem = z.infer<typeof InventoryItem>;

export const Inventory = z.strictObject({
  version: z.literal(0),
  /** Purposes from draft specs (SPEC-027 chapters, SPEC-028 taste) that are not yet in contracts. */
  plannedPurposes: z.array(z.string().regex(/^[a-z0-9.]+$/)).default([]),
  play: z.strictObject({
    encryptedInTransit: z.boolean(),
    deletionRequest: z.boolean(),
    independentSecurityReview: z.boolean(),
  }),
  recipients: z.array(InventoryRecipient).min(1),
  items: z.array(InventoryItem).min(1),
});
export type Inventory = z.infer<typeof Inventory>;
