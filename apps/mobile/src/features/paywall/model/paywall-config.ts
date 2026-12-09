/**
 * Paywall config (SPEC-033 SG-BILL-001..003). Prices and the free tier from docs/research/pricing/DECISIONS.md
 * (2026-12-07), in US cents. PLACEHOLDER until the store slice: W5 replaces these with storefront prices.
 */
import * as z from 'zod';

export const PaywallConfig = z
  .strictObject({
    monthlyCents: z.int().positive(),
    yearlyCents: z.int().positive(),
    previewDays: z.int().positive(),
    freeLettersPerWeek: z.int().positive(),
  })
  .readonly();
export type PaywallConfig = z.infer<typeof PaywallConfig>;

export const PAYWALL_CONFIG: PaywallConfig = PaywallConfig.parse({
  monthlyCents: 999,
  yearlyCents: 7999,
  previewDays: 7,
  freeLettersPerWeek: 60,
});
