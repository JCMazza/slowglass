/**
 * File-system boundary for the loader: lists and reads case files. Everything above this file works on
 * strings, so the loader is testable with an in-memory map.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface CaseSource {
  /** Text of a file relative to the cases root, or null when absent. */
  read(rel: string): string | null;
  /** Sorted `.yaml` file names in a folder relative to the cases root (empty when absent). */
  list(dir: string): readonly string[];
}

export function fsSource(root: string): CaseSource {
  return {
    read: (rel) => {
      const p = join(root, rel);
      return existsSync(p) ? readFileSync(p, 'utf8') : null;
    },
    list: (dir) => {
      const p = join(root, dir);
      if (!existsSync(p)) return [];
      return readdirSync(p)
        .filter((f) => f.endsWith('.yaml'))
        .sort();
    },
  };
}

/** In-memory source for tests: keys are paths relative to the cases root, with forward slashes. */
export function memorySource(files: Readonly<Record<string, string>>): CaseSource {
  return {
    read: (rel) => files[rel] ?? null,
    list: (dir) =>
      Object.keys(files)
        .filter(
          (k) => k.startsWith(`${dir}/`) && !k.slice(dir.length + 1).includes('/') && k.endsWith('.yaml'),
        )
        .map((k) => k.slice(dir.length + 1))
        .sort(),
  };
}
