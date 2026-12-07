/**
 * Onboarding config (SPEC-030 SG-ONBOARD-002; SPEC-014 SG-CNS-006). Placeholder values, parsed with zod at
 * module load like any other config: the price plate (W5 replaces it with store prices before launch) and the
 * thinking-service recipient. The recipient descriptor is the canonical `DataRecipient`; screens build their
 * copy from it and never name a vendor in code. O replaces this source with the signed /v1/config recipients
 * of the active route and its fallback chain.
 */
import * as z from 'zod';
import { DataRecipient } from '@slowglass/contracts/privacy';

export const OnboardingConfig = z
  .strictObject({
    door: z.strictObject({
      /** Display strings, already formatted for the storefront currency. */
      monthly: z.string().min(1),
      yearly: z.string().min(1),
      freeLettersPerWeek: z.int().positive(),
    }),
    /** Every recipient in the chat route's chain (SG-CNS-006); the first is the one named in the buttons. */
    recipients: z
      .array(z.strictObject({ recipient: DataRecipient, shortName: z.string().min(2).max(24) }))
      .min(1)
      .readonly(),
    /** Semver of the privacy policy shown with consent (consent_event.policy_version). */
    policyVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    /** Version of the S4 notice template (SPEC-014 D3). */
    noticeTemplateVersion: z.string().min(1),
    supportEmail: z.email(),
  })
  .readonly();
export type OnboardingConfig = z.infer<typeof OnboardingConfig>;

/** PLACEHOLDER values (zero spend, pre-launch). Mirrors relay/config/models.ts for the default recipient. */
export const ONBOARDING_CONFIG: OnboardingConfig = OnboardingConfig.parse({
  door: { monthly: '$9.99', yearly: '$79.99', freeLettersPerWeek: 60 },
  recipients: [
    {
      recipient: {
        id: 'anthropic',
        legalName: 'Anthropic, PBC',
        role: 'processor',
        purposeText: "to write Hollis's replies",
        location: 'us',
        retentionDays: 30,
        flaggedRetentionDays: 730,
        trainsOnData: false,
        dpaInPlace: true,
        policyUrl: 'https://www.anthropic.com/legal/privacy',
      },
      shortName: 'Anthropic',
    },
  ],
  policyVersion: '0.1.0',
  noticeTemplateVersion: 'S4-2026-12-06',
  supportEmail: 'support@slowglass.example', // PLACEHOLDER: founder sets the real support address
});
