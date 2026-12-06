/**
 * Consent purposes and keys (privacy spec §6.1). Closed union; erasableSyntaxOnly forbids enums.
 */
import * as z from 'zod';

export const PURPOSES = [
  'health.local', // C1
  'ai.cloud', // C2 (per recipient)
  'ai.cloud.context.shotlog', // C2a
  'ai.cloud.context.checkins', // C2b
  'ai.cloud.context.healthnotes', // C2c
  'ai.cloud.image', // JIT
  'ai.cloud.audio', // JIT, reserved for v1.1
  'ai.cloud.websearch', // JIT on errand.research
  'improve.diagnostics',
  'notify.detailed',
  'backup.os',
] as const;
export const Purpose = z.enum(PURPOSES);
export type Purpose = z.infer<typeof Purpose>;

/** `${purpose}:${recipientId}`, or `${purpose}:-` when no recipient is involved. */
export type ConsentKey = `${Purpose}:${string}`;
const CONSENT_KEY_RE = new RegExp(
  `^(?:${PURPOSES.map((p) => p.replaceAll('.', String.raw`\.`)).join('|')}):(?:-|[a-z0-9-]+)$`,
);
export const ConsentKey = z.custom<ConsentKey>((v) => typeof v === 'string' && CONSENT_KEY_RE.test(v));

export function consentKey(purpose: Purpose, recipientId: string | null): ConsentKey {
  return `${purpose}:${recipientId ?? '-'}`;
}

export const Decision = z.enum(['granted', 'declined', 'withdrawn']);
export type Decision = z.infer<typeof Decision>;
export const ConsentState = z.enum(['unknown', 'granted', 'declined', 'withdrawn', 'stale']);
export type ConsentState = z.infer<typeof ConsentState>;
export const ConsentSurface = z.enum(['onboarding', 'settings', 'jit', 'reconsent']);
export type ConsentSurface = z.infer<typeof ConsentSurface>;
