/**
 * ReportDO: SQLite-backed Durable Object (user-submitted reports, 90-day alarm purge).
 * Typed stub created by M0; owner W5. Bound in relay/wrangler.jsonc (new_sqlite_classes); no methods until W5.
 */
import { DurableObject } from 'cloudflare:workers';

export class ReportDO extends DurableObject {
  readonly kind = 'report';
}
