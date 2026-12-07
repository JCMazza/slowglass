/**
 * Renders the store answers as the committed review file `privacy/generated/store-answers.md`
 * (SPEC-029 SG-PRIV-006). Deterministic: same inventory, same bytes.
 * @complexity time O(n) for n rows; space O(n)
 */
import type { Inventory } from '../inventory/schema';
import { privacyManifest, storeAnswers } from './labels';
import { recipientRows } from './recipients';

const yesNo = (b: boolean): string => (b ? 'Yes' : 'No');
const cell = (s: string): string => s.replaceAll('|', '\\|');

function appleSection(inv: Inventory): string[] {
  const rows = storeAnswers(inv).apple;
  return [
    '## Apple App Privacy label',
    '',
    'Data used to track you: none. Every type below is collected for the listed purposes only.',
    '',
    '| Data type | Linked to the user | Tracking | Purposes | Inventory items |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(
      (r) =>
        `| ${r.type} | ${yesNo(r.linked)} | ${yesNo(r.tracking)} | ${r.purposes.join(', ')} | ${r.items.join(', ')} |`,
    ),
    '',
    '### NSPrivacyCollectedDataTypes (for `expo.ios.privacyManifests`)',
    '',
    '```json',
    JSON.stringify(privacyManifest(rows), null, 2),
    '```',
  ];
}

function playSection(inv: Inventory): string[] {
  const { play, playGlobal } = storeAnswers(inv);
  return [
    '## Google Play Data safety',
    '',
    `- Collects or shares required user data types: ${yesNo(play.length > 0)}`,
    `- Data is encrypted in transit: ${yesNo(playGlobal.encryptedInTransit)}`,
    `- Users can request that data is deleted: ${yesNo(playGlobal.deletionRequest)}`,
    `- Independent security review: ${yesNo(playGlobal.independentSecurityReview)}`,
    '',
    '| Category / type | Collected | Shared | Ephemeral | Optional | Purposes | Inventory items |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...play.map(
      (r) =>
        `| ${r.type} | Yes | ${yesNo(r.shared)} | ${yesNo(r.ephemeral)} | ${yesNo(r.optional)} | ${cell(r.purposes.join('; '))} | ${r.items.join(', ')} |`,
    ),
  ];
}

function recipientSection(inv: Inventory): string[] {
  return [
    '## Policy recipient table',
    '',
    '| Recipient | Role | Receives | Why | Keeps it for | Where |',
    '| --- | --- | --- | --- | --- | --- |',
    ...recipientRows(inv).map(
      (r) =>
        `| ${cell(r.legalName)} | ${r.role} | ${cell(r.receives.join('; '))} | ${cell(r.purpose)} | ${cell(r.retention)} | ${r.location.toUpperCase()} |`,
    ),
  ];
}

export function renderStoreAnswers(inv: Inventory): string {
  return [
    '# Store answers (generated)',
    '',
    '<!-- Generated from privacy/inventory.yaml by @slowglass/privacy. Do not edit by hand:',
    '     change the inventory, then run `pnpm --filter @slowglass/privacy test -u` and review the diff. -->',
    '',
    'DRAFT pending counsel review (privacy spec §15). Only items with status `v1` are counted; planned',
    'items (Life Chapters, the taste log) appear here when they ship.',
    '',
    ...appleSection(inv),
    '',
    ...playSection(inv),
    '',
    ...recipientSection(inv),
    '',
  ].join('\n');
}
