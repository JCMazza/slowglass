/**
 * Node side of the build: reads the inputs, runs the pure `buildSite`, formats HTML with the repo's
 * Prettier config (so the committed pages pass `prettier --check`) and adds `_headers`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromPromise } from '@slowglass/core';
import { format, resolveConfig } from 'prettier';
import { parseDocument } from 'yaml';
import { buildSite } from './build-site';
import { PAGES } from './pages';

export type SiteFiles = Readonly<Record<string, string>>;
export type SiteFilesResult =
  | { readonly ok: true; readonly files: SiteFiles }
  | { readonly ok: false; readonly problems: readonly string[] };

/** Edge headers for the static pages: no script, no third-party request, no framing (SG-PRIV-010). */
export const HEADERS = `/*
  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
`;

function yamlAt(path: string): { value: unknown } | { problem: string } {
  const doc = parseDocument(readFileSync(path, 'utf8'), { uniqueKeys: true, prettyErrors: false });
  const first = doc.errors[0];
  return first === undefined ? { value: doc.toJS() } : { problem: `${path}: ${first.code}` };
}

/** Reads `content/`, `content/site.yaml` and `privacy/inventory.yaml` relative to the package root. */
export function readInputs(
  root: string,
): { inventory: unknown; site: unknown; content: Record<string, string> } | string {
  const inv = yamlAt(join(root, '../../privacy/inventory.yaml'));
  const site = yamlAt(join(root, 'content/site.yaml'));
  if ('problem' in inv) return inv.problem;
  if ('problem' in site) return site.problem;
  const content = Object.fromEntries(
    PAGES.map((p) => [p.slug, readFileSync(join(root, `content/${p.slug}.md`), 'utf8')]),
  );
  return { inventory: inv.value, site: site.value, content };
}

export async function siteFiles(root: string): Promise<SiteFilesResult> {
  const inputs = readInputs(root);
  if (typeof inputs === 'string') return { ok: false, problems: [inputs] };
  const built = buildSite(inputs);
  if (!built.ok) return built;
  const config = (await resolveConfig(join(root, 'public/index.html'))) ?? {};
  const formatted = await fromPromise(
    async () =>
      Promise.all(
        Object.entries(built.files).map(
          async ([name, html]) => [name, await format(html, { ...config, parser: 'html' })] as const,
        ),
      ),
    () => 'prettier could not format the pages',
  );
  if (!formatted.ok) return { ok: false, problems: [formatted.error] };
  return { ok: true, files: { ...Object.fromEntries(formatted.value), _headers: HEADERS } };
}
