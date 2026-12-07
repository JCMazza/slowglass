/**
 * Generated blocks (SPEC-029 SG-PRIV-012): the policy recipient table and the health-data processor list
 * come from the privacy inventory, never from hand-written copy. All text is escaped.
 * @complexity time O(r·i) for r recipients and i items; space O(r)
 */
import { recipientRows, type Inventory } from '@slowglass/privacy';
import { escapeHtml } from '../markdown/inline';

const ROLE: Record<string, string> = {
  processor: 'Service provider',
  self: 'Us',
  platform: 'App store and backup',
  'independent-source': 'Public catalogue',
};

const link = (name: string, url: string | undefined): string =>
  url === undefined ? escapeHtml(name) : `<a href="${escapeHtml(url)}">${escapeHtml(name)}</a>`;

export function recipientTable(inv: Inventory): string {
  const rows = recipientRows(inv).map(
    (r) =>
      `<tr><td>${link(r.legalName, r.policyUrl)}<br>${escapeHtml(ROLE[r.role] ?? r.role)}</td>` +
      `<td>${escapeHtml(r.receives.join('; '))}</td><td>${escapeHtml(r.purpose)}</td>` +
      `<td>${escapeHtml(r.retention)}</td><td>${r.location.toUpperCase()}</td></tr>`,
  );
  return (
    '<div class="table"><table><thead><tr><th scope="col">Who</th><th scope="col">What they receive</th>' +
    '<th scope="col">Why</th><th scope="col">How long they keep it</th><th scope="col">Where</th></tr></thead>' +
    `<tbody>${rows.join('')}</tbody></table></div>`
  );
}

/** Processors that receive any v1 item declared as health data. */
export function healthProcessors(inv: Inventory): string {
  const health = inv.items.filter(
    (i) =>
      i.status === 'v1' &&
      (i.apple?.type === 'Health' || i.play?.type === 'Health and fitness / Health info'),
  );
  const ids = new Set(health.flatMap((i) => i.recipients));
  const items = inv.recipients
    .filter((r) => ids.has(r.id))
    .map((r) => `<li>${link(r.legalName, r.policyUrl)}: ${escapeHtml(r.purpose)}</li>`);
  return `<ul>${items.join('')}</ul>`;
}
