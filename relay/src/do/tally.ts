/**
 * TallyDO: SQLite-backed Durable Object (crisis-referral counts by US state).
 * Typed stub created by M0; owner W5. Bound in relay/wrangler.jsonc (new_sqlite_classes); no methods until W5.
 */
import { DurableObject } from 'cloudflare:workers';

export class TallyDO extends DurableObject {
  readonly kind = 'tally';
}
