/**
 * Builds the legal site from Markdown content, the site values and the privacy inventory
 * (SPEC-029 SG-PRIV-010..015). Pure: callers read files and format the output.
 * @complexity time O(total content bytes + r·i); space O(output)
 */
import { validateInventory, type Inventory } from '@slowglass/privacy';
import * as z from 'zod';
import { renderMarkdown } from '../markdown/render';
import { healthProcessors, recipientTable } from './blocks';
import { layout } from './layout';
import { CRISIS_NUMBERS, PAGES } from './pages';

export const SiteFile = z.strictObject({
  primaryRecipient: z.string().min(1),
  values: z.record(z.string().regex(/^[A-Za-z.]+$/), z.string().min(1)),
});
export type SiteFile = z.infer<typeof SiteFile>;

export interface SiteInput {
  readonly inventory: unknown;
  readonly site: unknown;
  /** Markdown source by page slug. */
  readonly content: Readonly<Record<string, string>>;
}
export type SiteResult =
  | { readonly ok: true; readonly files: Readonly<Record<string, string>> }
  | { readonly ok: false; readonly problems: readonly string[] };

function values(site: SiteFile, inv: Inventory): Map<string, string> | string {
  const primary = inv.recipients.find((r) => r.id === site.primaryRecipient);
  if (primary === undefined)
    return `site.yaml: primaryRecipient ${site.primaryRecipient} is not in the inventory`;
  return new Map([...Object.entries(site.values), ['primaryRecipient.legalName', primary.legalName]]);
}

/** Replace known `{{name}}` placeholders; unknown ones stay and fail the render (SG-PRIV-013). */
const fill = (src: string, vals: ReadonlyMap<string, string>): string =>
  src.replace(/\{\{\s*([A-Za-z.]+)\s*\}\}/gu, (m, name: string) => vals.get(name) ?? m);

function page(slug: string, src: string, blocks: Readonly<Record<string, string>>): string[] | string {
  const r = renderMarkdown(src, blocks);
  if (!r.ok) return r.problems.map((p) => `content/${slug}.md:${String(p.line)}: ${p.reason}`);
  const missing = slug === 'crisis-protocol' ? CRISIS_NUMBERS.filter((n) => !r.html.includes(n)) : [];
  return missing.length > 0
    ? [`content/${slug}.md: the crisis page must name ${missing.join(', ')}`]
    : r.html;
}

export function buildSite(input: SiteInput): SiteResult {
  const inv = validateInventory(input.inventory);
  if (!inv.ok) return { ok: false, problems: inv.error.paths.map((p) => `privacy/inventory.yaml: ${p}`) };
  const site = SiteFile.safeParse(input.site);
  if (!site.success)
    return { ok: false, problems: site.error.issues.map((i) => `site.yaml: ${i.path.join('.')}`) };
  const vals = values(site.data, inv.value);
  if (typeof vals === 'string') return { ok: false, problems: [vals] };
  const blocks = { recipients: recipientTable(inv.value), 'health-processors': healthProcessors(inv.value) };
  const problems: string[] = [];
  const files: Record<string, string> = {};
  for (const p of PAGES) {
    const src = input.content[p.slug];
    const body =
      src === undefined ? [`content/${p.slug}.md: missing`] : page(p.slug, fill(src, vals), blocks);
    if (typeof body === 'string') files[`${p.slug}.html`] = layout(p, body);
    else problems.push(...body);
  }
  return problems.length === 0 ? { ok: true, files } : { ok: false, problems };
}
