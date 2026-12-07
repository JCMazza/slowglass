/**
 * spec-lint (O-owned; SPEC-PROCESS §6, §12). Lite mode (default, until Dec 18): front matter, requirement
 * line format, registered areas and unique IDs are errors; EARS phrasing, required headings and the
 * 250-line budget are warnings. `--strict` makes every finding an error.
 * Usage: tsx scripts/spec-lint.ts [--strict]
 * @complexity time O(total spec bytes) space O(requirement count)
 */
import * as z from 'zod';
import { AREAS, EARS, loadSpec, REQ_LINE, specFiles } from './lib/specs';

const FrontMatter = z.looseObject({
  id: z.string().regex(/^SPEC-\d{3}$/),
  title: z.string().min(3),
  status: z.union([
    z.enum(['draft', 'proposed', 'accepted', 'implementing', 'verified']),
    z.string().regex(/^superseded-by:SPEC-\d{3}$/),
  ]),
  owner: z.string().min(1),
  reviewers: z.array(z.string()).min(1),
  safety_critical: z.boolean(),
  systems: z.array(z.string()).min(1),
  areas: z.array(z.string()).min(1),
});

const REQUIRED_HEADINGS = [/^## \d+\. Problem/m, /^## \d+\. .*Requirements/m, /^## \d+\. .*[Pp]ropert/m];
const MAX_LINES = 250;
/** SPEC-PROCESS §12: these may stay single files over budget until O splits them into folders. */
const LINE_BUDGET_EXEMPT = new Set(['SPEC-023', 'SPEC-025']);

interface Finding {
  readonly level: 'error' | 'warn';
  readonly where: string;
  readonly msg: string;
}

export function lintSpecs(paths: readonly string[], strict: boolean): Finding[] {
  const out: Finding[] = [];
  const soft = (where: string, msg: string): void => {
    out.push({ level: strict ? 'error' : 'warn', where, msg });
  };
  const seen = new Map<string, string>();
  for (const path of paths) {
    const spec = loadSpec(path);
    const fm = FrontMatter.safeParse(spec.frontMatter);
    if (!fm.success) {
      out.push({
        level: 'error',
        where: path,
        msg: `front matter: ${fm.error.issues.map((i) => i.path.join('.')).join(', ')}`,
      });
    }
    const specId = fm.success ? fm.data.id : '';
    if (spec.lines.length > MAX_LINES && !LINE_BUDGET_EXEMPT.has(specId))
      soft(path, `${String(spec.lines.length)} lines > ${String(MAX_LINES)} (split into a folder)`);
    for (const h of REQUIRED_HEADINGS) if (!h.test(spec.body)) soft(path, `missing heading ${h.source}`);
    spec.lines.forEach((line, i) => {
      if (!line.startsWith('- SG-')) return;
      const where = `${path}:${String(i + 1)}`;
      const m = REQ_LINE.exec(line);
      if (!m) {
        out.push({
          level: 'error',
          where,
          msg: 'requirement line must be `- SG-AREA-NNN (pattern) sentence`',
        });
        return;
      }
      const [, id = '', , sentence = ''] = m;
      const area = id.split('-')[1] ?? '';
      if (!AREAS.has(area)) out.push({ level: 'error', where, msg: `unregistered area ${area}` });
      const prev = seen.get(id);
      if (prev !== undefined) out.push({ level: 'error', where, msg: `duplicate ${id} (first at ${prev})` });
      else seen.set(id, where);
      if (!EARS.test(sentence)) soft(where, `${id} does not match the EARS pattern`);
      if ((sentence.match(/\bshall\b/g) ?? []).length > 1) soft(where, `${id} has more than one "shall"`);
    });
  }
  return out;
}

function main(): void {
  const strict = process.argv.includes('--strict');
  const findings = lintSpecs(specFiles(), strict);
  const errors = findings.filter((f) => f.level === 'error');
  const warns = findings.length - errors.length;
  for (const f of errors) console.error(`error ${f.where}: ${f.msg}`);
  if (warns > 0)
    console.log(
      `spec-lint: ${String(warns)} warning(s) (lite mode; run with --strict to list them as errors)`,
    );
  if (process.argv.includes('--verbose'))
    for (const f of findings) if (f.level === 'warn') console.log(`warn ${f.where}: ${f.msg}`);
  console.log(`spec-lint: ${String(specFiles().length)} spec(s), ${String(errors.length)} error(s)`);
  if (errors.length > 0) process.exit(1);
}

if (process.argv[1]?.endsWith('spec-lint.ts')) main();
