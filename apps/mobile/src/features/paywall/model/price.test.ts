/** SPEC-033 price display. */
import { PAYWALL_CONFIG } from './paywall-config';
import { formatUsd, perMonthCents } from './price';

test('SG-BILL-002: the plate prices match the pricing decision', () => {
  expect(formatUsd(PAYWALL_CONFIG.monthlyCents)).toBe('$9.99');
  expect(formatUsd(PAYWALL_CONFIG.yearlyCents)).toBe('$79.99');
  expect(formatUsd(perMonthCents(PAYWALL_CONFIG.yearlyCents))).toBe('$6.67');
});

test('SG-BILL-002: cents are always two digits', () => {
  expect(formatUsd(0)).toBe('$0.00');
  expect(formatUsd(5)).toBe('$0.05');
  expect(formatUsd(1000)).toBe('$10.00');
});

test('SG-BILL-002 P1: a year of a monthly price spreads back to that price', () => {
  for (let cents = 1; cents <= 5000; cents += 7) expect(perMonthCents(cents * 12)).toBe(cents);
});
