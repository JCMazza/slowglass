/**
 * POST /v1/reports body (privacy spec SG-RPT). The user previews exactly what is sent. There is no email
 * or contact field: the schema is strict, so adding one fails to parse. No install ID is stored.
 */
import * as z from 'zod';
import { AnonProof } from '../relay/routes';

export const ReportReason = z.enum(['harmful', 'inaccurate', 'inappropriate', 'medical-advice', 'other']);
export type ReportReason = z.infer<typeof ReportReason>;

export const ReportPayload = z
  .strictObject({
    reason: ReportReason,
    note: z.string().max(1000).exactOptional(),
    /** The reported message and up to 7 preceding turns, as previewed by the user. */
    excerpt: z
      .array(z.strictObject({ role: z.enum(['user', 'assistant']), text: z.string().max(8000) }).readonly())
      .min(1)
      .max(8)
      .readonly(),
    personaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    appVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    anonProof: AnonProof.exactOptional(),
  })
  .readonly();
export type ReportPayload = z.infer<typeof ReportPayload>;

export const ReportReceipt = z.strictObject({ receipt: z.string().regex(/^[A-Za-z0-9_-]{22}$/) }).readonly();
export type ReportReceipt = z.infer<typeof ReportReceipt>;
