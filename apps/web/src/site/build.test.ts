import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { buildSite } from './build-site';
import { readInputs, siteFiles } from './files';
import { DRAFT_BANNER } from './layout';
import { PAGES } from './pages';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

function inputs(): Exclude<ReturnType<typeof readInputs>, string> {
  const r = readInputs(ROOT);
  if (typeof r === 'string') throw new Error(r);
  return r;
}
function pages(): Readonly<Record<string, string>> {
  const r = buildSite(inputs());
  if (!r.ok) throw new Error(r.problems.join('\n'));
  return r.files;
}

describe('legal site', () => {
  test('SG-PRIV-016 the committed pages in public/ match the build output', async () => {
    const built = await siteFiles(ROOT);
    if (!built.ok) throw new Error(built.problems.join('\n'));
    for (const [name, text] of Object.entries(built.files)) {
      expect(
        readFileSync(join(ROOT, 'public', name), 'utf8'),
        `${name} is stale: pnpm --filter @slowglass/web build`,
      ).toBe(text);
    }
  });

  test('SG-PRIV-010 SG-PRIV-011 every page is static, script-free, first-party only and marked DRAFT', () => {
    const files = pages();
    expect(Object.keys(files).sort()).toEqual(PAGES.map((p) => `${p.slug}.html`).sort());
    for (const [name, html] of Object.entries(files)) {
      expect(html, name).toContain(DRAFT_BANNER);
      expect(html.toLowerCase(), name).not.toMatch(/<script|<iframe|<img|<link|<form|\son[a-z]+=/u);
      const srcs = [...html.matchAll(/(?:src|href)="([^"]+)"/gu)].map((m) => m[1] ?? '');
      expect(
        srcs.filter((u) => /^https?:/u.test(u) && !/^https:\/\//u.test(u)),
        name,
      ).toEqual([]);
    }
  });

  test('SG-PRIV-012 the recipient table lists every v1 recipient from the inventory and no planned one', () => {
    const privacy = pages()['privacy.html'] ?? '';
    for (const name of ['Anthropic, PBC', 'Cloudflare, Inc.', 'RevenueCat, Inc.', 'Slowglass LLC']) {
      expect(privacy).toContain(name);
    }
    expect(privacy).not.toContain('TVmaze');
    const health = pages()['health-data.html'] ?? '';
    expect(health).toContain('Anthropic, PBC');
    expect(health).not.toContain('RevenueCat');
  });

  test('SG-PRIV-013 an unresolved placeholder fails the build', () => {
    const base = inputs();
    const r = buildSite({ ...base, content: { ...base.content, terms: 'Hello {{unknownThing}}' } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toEqual(['content/terms.md:1: unresolved placeholder']);
  });

  test('SG-PRIV-014 a link with a disallowed scheme fails the build', () => {
    const base = inputs();
    const r = buildSite({ ...base, content: { ...base.content, terms: '[x](http://example.org)' } });
    expect(r.ok).toBe(false);
  });

  test('SG-PRIV-015 the crisis page must name 988, 741741 and 911', () => {
    const base = inputs();
    const r = buildSite({ ...base, content: { ...base.content, 'crisis-protocol': 'Call 988.' } });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.problems).toEqual(['content/crisis-protocol.md: the crisis page must name 741741, 911']);
    const ok = pages()['crisis-protocol.html'] ?? '';
    for (const n of ['988', '741741', '911']) expect(ok).toContain(n);
  });

  test('SG-PRIV-012 site retention values agree with the inventory wording', () => {
    const { site, inventory } = inputs();
    const s = site as { values: Record<string, string> };
    const inv = inventory as { recipients: { id: string; retention: string }[] };
    const anthropic = inv.recipients.find((r) => r.id === 'anthropic')?.retention ?? '';
    expect(anthropic).toContain(`${s.values['primaryRecipient.retentionDays'] ?? '?'} days`);
    const cloudflare = inv.recipients.find((r) => r.id === 'cloudflare')?.retention ?? '';
    expect(cloudflare).toContain(`${s.values['relay.installRetentionDays'] ?? '?'} days`);
  });
});
