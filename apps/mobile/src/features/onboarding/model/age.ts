/**
 * Age gate decisions (SPEC-014 SG-AGE-002..005). Pure. Only the outcome `{gate, source, checkedAt}` is ever
 * stored; the year and month the person typed stay in this function's arguments.
 * Without a day of birth, the birth month counts as "birthday not yet passed" (SPEC-030 §16: protects
 * minors; counsel to confirm). @complexity time O(1)
 */
import type { AgeSignalResult } from '../../../shared/lib/index';

const ADULT_AGE = 18;
const EARLIEST_YEAR = 1900;

export type Gate = 'adult' | 'blocked';
export interface AgeGateRecord {
  readonly gate: Gate;
  readonly source: 'os' | 'dob';
  readonly checkedAt: number;
}

/** Whole years completed by `now` for someone born in `year`/`month` (1–12), day unknown. */
export function completedYears(birth: { readonly year: number; readonly month: number }, now: Date): number {
  const months = (now.getFullYear() - birth.year) * 12 + (now.getMonth() + 1 - birth.month);
  // The birth month itself counts as not yet passed: subtract one month before flooring.
  return Math.floor((months - 1) / 12);
}

/** A typed year is usable if it is four digits between 1900 and this year. */
export function parseBirthYear(text: string, now: Date): number | null {
  if (!/^\d{4}$/.test(text.trim())) return null;
  const y = Number(text.trim());
  return y >= EARLIEST_YEAR && y <= now.getFullYear() ? y : null;
}

export function gateFromDob(birth: { readonly year: number; readonly month: number }, now: Date): Gate {
  return completedYears(birth, now) >= ADULT_AGE ? 'adult' : 'blocked';
}

/** `null` means "no usable signal": ask for the date of birth (SG-AGE-002). */
export function gateFromSignal(s: AgeSignalResult): Gate | null {
  switch (s.kind) {
    case 'adult':
      return 'adult';
    case 'minor':
      return 'blocked';
    case 'none':
      return null;
  }
}
