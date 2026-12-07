/**
 * SpendDO: SQLite-backed Durable Object (daily spend and request totals by tier; breaker levels).
 * Typed stub created by M0; owner W5. Bound in relay/wrangler.jsonc (new_sqlite_classes); no methods until W5.
 */
import { DurableObject } from 'cloudflare:workers';

export class SpendDO extends DurableObject {
  readonly kind = 'spend';
}
