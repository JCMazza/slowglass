/**
 * spec-trace (O-owned; SPEC-PROCESS §12). Requirement IDs declared in docs/specs must be cited by a test,
 * bench, eval or Maestro flow, and every cited ID must exist. Lite mode (default, until Dec 18): an
 * unknown cited ID is an error; an untested requirement of a non-draft spec is a warning. `--strict`
 * (for `verified` specs) makes untested requirements and properties errors.
 * Usage: tsx scripts/spec-trace.ts [--strict]
 * @complexity time O(total bytes scanned): one regex pass per file
 */
import { statSync } from 'node:fs';
import { join } from 'node:path';

import { glob, read, ROOT } from './lib/repo';
import { loadSpec, PROP_ID, REQ_ID, specFiles, statusOf } from './lib/specs';

const EVIDENCE = ['**/*.test.ts', '**/*.test.tsx', '**/*.bench.ts', 'evals/**/*', '.maestro/**/*'];

function collect(paths: readonly string[], re: RegExp): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of paths) for (const m of read(p).matchAll(re)) if (!out.has(m[0])) out.set(m[0], p);
  return out;
}

function main(): void {
  const strict = process.argv.includes('--strict');
  const specs = specFiles().map(loadSpec);
  const declared = new Map<string, string>();
  const declaredProps = new Map<string, string>();
  for (const s of specs) {
    for (const line of s.lines) {
      const m = /^- (SG-[A-Z]+-\d{3}) /u.exec(line);
      if (m?.[1] !== undefined) declared.set(m[1], s.path);
    }
    for (const m of s.body.matchAll(PROP_ID)) declaredProps.set(m[0], s.path);
  }
  const statusByPath = new Map(specs.map((s) => [s.path, statusOf(s)]));
  // `evals/**/*` also matches folders, and session worktrees under .claude/ are other branches' code.
  const evidence = glob(EVIDENCE, ['.claude/']).filter(
    (p) => !p.includes('node_modules/') && statSync(join(ROOT, p)).isFile(),
  );
  const cited = collect(evidence, REQ_ID);
  const citedProps = collect(evidence, PROP_ID);

  const unknown = [...cited.keys()].filter((id) => !declared.has(id));
  const untested = [...declared.entries()].filter(
    ([id, p]) => !cited.has(id) && statusByPath.get(p) !== 'draft',
  );
  const untestedProps = [...declaredProps.keys()].filter((id) => !citedProps.has(id));

  for (const id of unknown)
    console.error(`error: ${id} cited in ${cited.get(id) ?? '?'} is not declared in any spec`);
  if (strict) {
    for (const [id, p] of untested) console.error(`error: ${id} (${p}) has no test, bench, eval or flow`);
    for (const id of untestedProps) console.error(`error: ${id} has no test.prop`);
  } else if (untested.length + untestedProps.length > 0) {
    console.log(
      `spec-trace: ${String(untested.length)} requirement(s) and ${String(untestedProps.length)} property(ies) not yet traced (lite mode)`,
    );
  }
  console.log(
    `spec-trace: ${String(declared.size)} declared, ${String(cited.size)} cited, ${String(unknown.length)} unknown`,
  );
  if (unknown.length > 0 || (strict && untested.length + untestedProps.length > 0)) process.exit(1);
}

main();
