/**
 * Legal site build (SPEC-029 §3.3). Node boundary: reads content, site values and the privacy inventory,
 * renders static HTML, formats it with Prettier and writes `public/` (or `--out <dir>`).
 * `--check` writes nothing and exits 1 if the committed pages differ (SG-PRIV-016).
 *
 *   pnpm --filter @slowglass/web build
 *   pnpm --filter @slowglass/web build -- --check
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { siteFiles, type SiteFiles } from './site/files';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const readOr = (path: string): string | null => (existsSync(path) ? readFileSync(path, 'utf8') : null);

function drift(files: SiteFiles, outDir: string): string[] {
  return Object.entries(files).flatMap(([name, text]) => {
    const path = join(outDir, name);
    const current = readOr(path);
    return current === text ? [] : [name];
  });
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: { check: { type: 'boolean', default: false }, out: { type: 'string' } },
  });
  const outDir = resolve(values.out ?? join(ROOT, 'public'));
  const built = await siteFiles(ROOT);
  if (!built.ok) {
    process.stderr.write(`web build failed:\n  ${built.problems.join('\n  ')}\n`);
    return 1;
  }
  if (values.check) {
    const stale = drift(built.files, outDir);
    if (stale.length > 0) {
      process.stderr.write(`web pages are stale; run the build: ${stale.join(', ')}\n`);
      return 1;
    }
    process.stdout.write(`web pages are current (${String(Object.keys(built.files).length)} files)\n`);
    return 0;
  }
  mkdirSync(outDir, { recursive: true });
  for (const [name, text] of Object.entries(built.files)) writeFileSync(join(outDir, name), text);
  process.stdout.write(`web build: ${String(Object.keys(built.files).length)} files → ${outDir}\n`);
  return 0;
}

process.exitCode = await main();
