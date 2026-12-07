/**
 * Branded IDs and units (STANDARDS §3). Brands are minted only by these zod schemas, so a raw string or
 * number cannot be passed where an ID or unit is expected. Money is integer micro-dollars and time is
 * integer epoch ms, so buckets and ledgers have no float drift.
 */
import * as z from 'zod';

const uuidV7 = z.uuid({ version: 'v7' });
const slug = (max: number) => z.string().regex(new RegExp(`^[a-z0-9][a-z0-9-]{0,${String(max - 1)}}$`));

export const TurnId = uuidV7.brand<'TurnId'>();
export type TurnId = z.infer<typeof TurnId>;
export const SessionId = uuidV7.brand<'SessionId'>();
export type SessionId = z.infer<typeof SessionId>;
export const NoteId = uuidV7.brand<'NoteId'>();
export type NoteId = z.infer<typeof NoteId>;
export const ConsentEventId = uuidV7.brand<'ConsentEventId'>();
export type ConsentEventId = z.infer<typeof ConsentEventId>;

/** Anonymous install ID: lowercase hex SHA-256 of the attested public key (06 §5.1). */
export const InstallId = z
  .string()
  .regex(/^[0-9a-f]{64}$/)
  .brand<'InstallId'>();
export type InstallId = z.infer<typeof InstallId>;
/** HMAC of the household id. Never logged anywhere (STANDARDS §8.1 R4). */
export const HouseholdId = z
  .string()
  .regex(/^[0-9a-f]{64}$/)
  .brand<'HouseholdId'>();
export type HouseholdId = z.infer<typeof HouseholdId>;

/** Open registry key of a model adapter ('anthropic', 'openai-compat', 'ollama', 'relay', 'fixture', …). */
export const ProviderKind = slug(32).brand<'ProviderKind'>();
export type ProviderKind = z.infer<typeof ProviderKind>;
/** Concrete provider instance ID used in errors and logs (usually equal to the ProviderKind). */
export const ProviderId = slug(32).brand<'ProviderId'>();
export type ProviderId = z.infer<typeof ProviderId>;
/** Our name for a model ('claude-haiku', 'ollama-local', 'fixture'). Device code never sees vendor model IDs. */
export const ModelKey = slug(48).brand<'ModelKey'>();
export type ModelKey = z.infer<typeof ModelKey>;
/** A route name such as 'chat.everyday' (06 §4.5). */
export const RouteId = z
  .string()
  .regex(/^[a-z]+(?:\.[a-z][a-z0-9-]*)+$/)
  .brand<'RouteId'>();
export type RouteId = z.infer<typeof RouteId>;
/** DataRecipient id ('anthropic', 'self-hosted-hollis'). */
export const RecipientId = slug(32).brand<'RecipientId'>();
export type RecipientId = z.infer<typeof RecipientId>;

export const UsdMicros = z.int().nonnegative().brand<'UsdMicros'>();
export type UsdMicros = z.infer<typeof UsdMicros>;
export const TokenCount = z.int().nonnegative().brand<'TokenCount'>();
export type TokenCount = z.infer<typeof TokenCount>;
/** Integer epoch milliseconds, UTC. */
export const EpochMs = z.int().nonnegative().brand<'EpochMs'>();
export type EpochMs = z.infer<typeof EpochMs>;
/** A calendar day in the user's zone, 'YYYY-MM-DD'. */
export const LocalDate = z.iso.date().brand<'LocalDate'>();
export type LocalDate = z.infer<typeof LocalDate>;
/**
 * Support reference shown with a failed letter (SPEC-025 §6.1): 6 Crockford base-32 characters (30 bits),
 * kept only in the on-device ring buffer and the only identifier ever shown to the user.
 */
export const SupportRef = z
  .string()
  .regex(/^[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{3}$/)
  .brand<'SupportRef'>();
export type SupportRef = z.infer<typeof SupportRef>;
