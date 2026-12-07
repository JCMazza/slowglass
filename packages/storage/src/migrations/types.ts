/**
 * The migration journal entry (06 §6.5, ADR-0005). Owner: W2.
 *
 * One linear journal: core, and later chapter (`ch_<id>_*`, SPEC-027) and taste tables, all append here with
 * the next version number. Rules for authors (enforced by `checkJournal` and the tests):
 * - Never edit a shipped migration; append a new one (checksums are pinned in migrations.test.ts).
 * - An additive migration keeps the previous `minCompatible`. Additive means only CREATE TABLE / INDEX /
 *   VIRTUAL TABLE / TRIGGER, `ALTER TABLE … ADD COLUMN` (nullable or with a DEFAULT), and INSERT of seed rows.
 * - Anything else (DROP, RENAME, a new CHECK on old data, a type change) is destructive: it ships one store
 *   release after the code stopped using the old shape, and it raises `minCompatible` to its own version.
 * - Every foreign key says ON DELETE (CASCADE or SET NULL), so an older build deleting a parent row never
 *   trips a constraint it does not know about.
 * - Enums that will grow (lanes, kinds, setting keys) are validated by zod at the repository, not by CHECK:
 *   SQLite cannot widen a CHECK without rebuilding the table.
 */
export interface Migration {
  /** The `user_version` after this migration (1-based, contiguous). */
  readonly version: number;
  readonly name: string;
  /**
   * The oldest build that can still read and write the DB after this migration, named by that build's
   * LATEST_SCHEMA_VERSION. Written to `meta.min_compatible_version` in the migration's own transaction.
   */
  readonly minCompatible: number;
  /** Executed in order inside one transaction. One statement each; no PRAGMA (connection pragmas live in the driver). */
  readonly statements: readonly string[];
}

/** Splits a DDL block owned elsewhere (e.g. contracts' CONSENT_EVENT_DDL) into single statements. No triggers. */
export function splitDdl(block: string): readonly string[] {
  return block
    .split(/;\s*(?:\n|$)/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
