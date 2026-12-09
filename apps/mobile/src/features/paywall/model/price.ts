/**
 * Price display for the plate (SPEC-033 SG-BILL-002). US dollars only until regional pricing opens.
 * @complexity time O(1) space O(1)
 */

/** 999 → "$9.99". `cents` is a non-negative integer. */
export function formatUsd(cents: number): string {
  const dollars = Math.floor(cents / 100);
  const rest = cents % 100;
  return `$${String(dollars)}.${String(rest).padStart(2, '0')}`;
}

/** The yearly price spread over 12 months, rounded to the nearest cent (7999 → 667). */
export function perMonthCents(yearlyCents: number): number {
  return Math.round(yearlyCents / 12);
}
