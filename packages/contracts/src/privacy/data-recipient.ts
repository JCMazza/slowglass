/**
 * Who receives data off the device (privacy spec §6.1, canonical). `null` in a capability descriptor
 * means the model runs on the device and needs no cloud consent. Changing legalName, retention or
 * location means asking again (06 §4.7).
 */
import * as z from 'zod';

export const DataRecipient = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9-]+$/),
    legalName: z.string().min(2),
    /** 'self' = Slowglass LLC's own self-hosted model (retentionDays 0; 06 §4.3). */
    role: z.enum(['processor', 'self']),
    purposeText: z.string().min(1),
    location: z.enum(['us', 'eu', 'other']),
    retentionDays: z.int().min(0),
    flaggedRetentionDays: z.int().min(0).exactOptional(),
    /** Providers that may train on data are rejected at config-parse time. */
    trainsOnData: z.literal(false),
    dpaInPlace: z.literal(true),
    policyUrl: z.url(),
  })
  .readonly();
export type DataRecipient = z.infer<typeof DataRecipient>;

export const Modality = z.enum(['text', 'image', 'audio']);
export type Modality = z.infer<typeof Modality>;

export const ProviderPrivacy = z
  .strictObject({
    recipient: DataRecipient.nullable(),
    modalities: z.array(Modality).readonly(),
    /** May be used for proactive drafting from the background task. */
    backgroundEligible: z.boolean(),
  })
  .readonly();
export type ProviderPrivacy = z.infer<typeof ProviderPrivacy>;
