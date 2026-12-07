/**
 * Shared helpers for repo scripts (O-owned). Scripts are boundary code: they read files, print, and exit.
 */
import { existsSync, globSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Sorted, forward-slash, repo-relative paths. */
export function glob(pattern: string | readonly string[], exclude: readonly string[] = []): string[] {
  const patterns = typeof pattern === 'string' ? [pattern] : [...pattern];
  const out = globSync(patterns, {
    cwd: ROOT,
    exclude: (p) => p === 'node_modules' || p.endsWith('/node_modules') || p.endsWith('\\node_modules'),
  })
    .map((p) => p.replaceAll('\\', '/'))
    .filter((p) => !exclude.some((x) => p.startsWith(x)));
  return [...new Set(out)].sort();
}

export const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
export const exists = (rel: string): boolean => existsSync(join(ROOT, rel));
export const rel = (abs: string): string => relative(ROOT, abs).replaceAll('\\', '/');

/** Formats with the repo's Prettier config so generated files pass `prettier --check`. */
async function formatFor(relPath: string, content: string): Promise<string> {
  const abs = join(ROOT, relPath);
  const options = (await prettier.resolveConfig(abs)) ?? {};
  return prettier.format(content, { ...options, filepath: abs });
}

/**
 * Writes a generated file, or in --check mode reports drift. Returns true when the file is current.
 */
export async function emit(relPath: string, content: string, check: boolean): Promise<boolean> {
  const formatted = await formatFor(relPath, content);
  const current = exists(relPath) ? read(relPath) : null;
  if (current === formatted) return true;
  if (check) {
    console.error(`stale generated file: ${relPath} (run \`pnpm gen\`)`);
    return false;
  }
  mkdirSync(dirname(join(ROOT, relPath)), { recursive: true });
  writeFileSync(join(ROOT, relPath), formatted);
  console.log(`wrote ${relPath}`);
  return true;
}

export const GENERATED_BANNER = 'GENERATED FILE. Do not edit by hand.';
