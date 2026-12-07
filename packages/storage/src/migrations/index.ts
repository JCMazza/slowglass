/**
 * Schema migrations (06 §6.5, ADR-0005, SPEC-009). Forward-only; one transaction per migration;
 * `PRAGMA user_version` is the applied version and `meta.min_compatible_version` says which older builds may
 * still open the DB after an OTA rollback. Tables are STRICT; instants are epoch-ms INTEGER. Owner: W2.
 * Authoring rules: see ./types.ts.
 */
import type { Migration } from './types';
import { V1_META, V2_SETTINGS_PRIVACY } from './v1-v2';
import { V3_TRANSCRIPT } from './v3-transcript';
import { V4_NOTEBOOK } from './v4-notebook';
import { V5_EXTENSION } from './v5-extension';

export type { Migration } from './types';

export const MIGRATIONS: readonly Migration[] = [
  V1_META,
  V2_SETTINGS_PRIVACY,
  V3_TRANSCRIPT,
  V4_NOTEBOOK,
  V5_EXTENSION,
];
export const LATEST_SCHEMA_VERSION = MIGRATIONS.length;

/** Migrations must be numbered 1..n without gaps; anything else is a build defect caught by tests. */
export function migrationsAreContiguous(migrations: readonly Migration[]): boolean {
  return migrations.every((m, i) => m.version === i + 1);
}

const ADDITIVE =
  /^(?:CREATE (?:UNIQUE INDEX|INDEX|TABLE|VIRTUAL TABLE|TRIGGER) |ALTER TABLE \w+ ADD COLUMN |INSERT INTO )/u;
const ADD_NOT_NULL_WITHOUT_DEFAULT = /^ALTER TABLE \w+ ADD COLUMN (?=[^;]*\bNOT NULL\b)(?![^;]*\bDEFAULT\b)/u;

/**
 * Whether one statement is OTA-safe (an older build keeps working against the result).
 * @complexity time O(len) space O(1)
 */
export function isAdditiveStatement(sql: string): boolean {
  const s = sql.trim().replace(/\s+/gu, ' ');
  return ADDITIVE.test(s) && !ADD_NOT_NULL_WITHOUT_DEFAULT.test(s);
}

/**
 * Every REFERENCES clause names its ON DELETE action (see ./types.ts). Counts every REFERENCES keyword, so a
 * clause in a shape the pattern does not know (`REFERENCES t (id)`, `REFERENCES t`) is refused, not skipped.
 */
export function foreignKeysDeclareOnDelete(sql: string): boolean {
  const s = sql.replace(/\s+/gu, ' ');
  const all = s.match(/\bREFERENCES\b/giu)?.length ?? 0;
  const declared = s.match(/\bREFERENCES \w+ ?\(\w+\) ON DELETE (?:CASCADE|SET NULL)\b/gu)?.length ?? 0;
  return all === declared;
}

/**
 * The whole-journal invariant: contiguous versions; `minCompatible` within 1..version and never decreasing;
 * an unchanged `minCompatible` only for purely additive migrations.
 * @complexity time O(total statement bytes) space O(1)
 */
export function checkJournal(migrations: readonly Migration[]): boolean {
  if (!migrationsAreContiguous(migrations)) return false;
  return migrations.every((m, i) => {
    const prev = i === 0 ? 1 : (migrations[i - 1]?.minCompatible ?? 1);
    if (m.minCompatible < prev || m.minCompatible < 1 || m.minCompatible > m.version) return false;
    if (!m.statements.every(foreignKeysDeclareOnDelete)) return false;
    return m.minCompatible !== prev || i === 0 || m.statements.every(isAdditiveStatement);
  });
}
