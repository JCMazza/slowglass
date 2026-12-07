/**
 * Validates eslint.config.mjs on the M0 fixture (STANDARDS §9.1: "validated on an M0 fixture before
 * freezing"). Each fixture file's first line declares the exact set of rules it must trigger.
 * Usage: tsx scripts/check-lint-fixtures.ts
 */
import { ESLint } from 'eslint';
import { ROOT, read, rel } from './lib/repo';

const EXPECT = /^\/\/ expect: (.+)$/mu;

async function main(): Promise<void> {
  const eslint = new ESLint({ cwd: ROOT, ignore: false });
  const results = await eslint.lintFiles(['tooling/lint-fixtures/**/*.{ts,tsx}']);
  let failures = 0;
  for (const r of results) {
    const file = rel(r.filePath);
    const m = EXPECT.exec(read(file));
    const declared = m?.[1]?.split(' -- ')[0]?.trim() ?? '';
    const expected = new Set(declared === 'none' ? [] : declared.split(',').map((s) => s.trim()));
    const actual = new Set(r.messages.map((x) => x.ruleId ?? `fatal: ${x.message}`));
    const missing = [...expected].filter((x) => !actual.has(x));
    const extra = [...actual].filter((x) => !expected.has(x));
    if (m === null || missing.length + extra.length > 0) {
      failures++;
      console.error(
        `${file}\n  expected: ${[...expected].join(', ') || 'none'}\n  actual:   ${[...actual].join(', ') || 'none'}`,
      );
    }
  }
  console.log(`lint fixtures: ${String(results.length)} file(s), ${String(failures)} mismatch(es)`);
  if (results.length === 0 || failures > 0) process.exit(1);
}

await main();
