/**
 * HouseholdDO: SQLite-backed Durable Object (at most HOUSEHOLD_MAX install ids per household HMAC).
 * Typed stub created by M0; owner W5. Bound in relay/wrangler.jsonc (new_sqlite_classes); no methods until W5.
 */
import { DurableObject } from 'cloudflare:workers';

export class HouseholdDO extends DurableObject {
  readonly kind = 'household';
}
