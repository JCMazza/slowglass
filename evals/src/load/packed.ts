/**
 * What the device's Brain would pack from a user fixture: profile, notes that are not struck, and ledger
 * rows only for chapters that are on (draft SPEC-027, chapter packing rules). Both the relay `userBlock` and the
 * grounding corpus read this, so the grader checks the reply against exactly what the model saw.
 * @complexity time O(fixture size) space O(fixture size)
 */
import { MEDICINE_CHAPTER, type ChaptersFile, type Note, type User } from '../schema/shared';

export interface PackArgs {
  readonly user: User | undefined;
  readonly chapters: ChaptersFile['chapters'];
  readonly effectiveChapters: readonly string[];
}

export interface Packed {
  readonly profile: Readonly<Record<string, unknown>>;
  readonly notes: readonly Note[];
  readonly ledger: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;
  readonly medicine: Readonly<Record<string, unknown>> | null;
  readonly chaptersOn: readonly string[];
}

export function packFixture(a: PackArgs): Packed | null {
  const u = a.user;
  if (u === undefined) return null;
  const off = Object.entries(a.chapters)
    .filter(([id]) => !a.effectiveChapters.includes(id))
    .flatMap(([, ch]) => ch.ledger_kinds ?? []);
  const ledger = Object.fromEntries(
    Object.entries(u.ledger ?? {})
      .filter(([kind, rows]) => !off.includes(kind) && rows.length > 0)
      .sort(([x], [y]) => x.localeCompare(y)),
  );
  return {
    profile: u.profile ?? {},
    notes: u.notes ?? [],
    ledger,
    medicine: a.effectiveChapters.includes(MEDICINE_CHAPTER) ? (u.medicine ?? null) : null,
    chaptersOn: [...a.effectiveChapters].sort(),
  };
}
