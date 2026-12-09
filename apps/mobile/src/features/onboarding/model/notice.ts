/**
 * Consent notice version (SPEC-014 D3; SPEC-030 SG-ONBOARD-007):
 * `noticeVersion = sha256(templateVersion ‖ canonicalJSON(recipient disclosure fields))`, so a provider swap or
 * a retention change makes a stored consent stale on its own. Canonical JSON = keys sorted, no whitespace.
 * @complexity time O(|fields|) space O(|fields|)
 */
import type { DataRecipient } from '@slowglass/contracts/privacy';
import { sha256Hex } from './sha256';

type Json = string | number | boolean | null | readonly Json[] | { readonly [k: string]: Json };

export function canonicalJson(v: Json): string {
  if (Array.isArray(v)) return `[${v.map((x: Json) => canonicalJson(x)).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    const entries = Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${canonicalJson(x)}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

/** The fields a person is told on the consent screen; any change to one of them asks again. */
function disclosureFields(r: DataRecipient): Json {
  return {
    id: r.id,
    legalName: r.legalName,
    role: r.role,
    purposeText: r.purposeText,
    location: r.location,
    retentionDays: r.retentionDays,
    flaggedRetentionDays: r.flaggedRetentionDays ?? null,
    trainsOnData: r.trainsOnData,
    policyUrl: r.policyUrl,
  };
}

export function noticeVersion(templateVersion: string, recipient: DataRecipient): string {
  return sha256Hex(`${templateVersion}${canonicalJson(disclosureFields(recipient))}`);
}

/** Each recipient with the notice version shown today: what a stored consent is checked against. */
export function currentNotices(c: {
  readonly noticeTemplateVersion: string;
  readonly recipients: readonly { readonly recipient: DataRecipient }[];
}): readonly { readonly recipientId: string; readonly noticeVersion: string }[] {
  return c.recipients.map(({ recipient }) => ({
    recipientId: recipient.id,
    noticeVersion: noticeVersion(c.noticeTemplateVersion, recipient),
  }));
}
