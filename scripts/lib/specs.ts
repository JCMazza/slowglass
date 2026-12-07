/** Spec parsing shared by spec-lint and spec-trace (SPEC-PROCESS §6, §12). */
import { parse as parseYaml } from 'yaml';
import { glob, read } from './repo';

export const REQ_ID = /\bSG-[A-Z]+-\d{3}\b/gu;
export const PROP_ID = /\bSPEC-\d{3}\/P\d+\b/gu;
/** One requirement per line, after the ID and pattern tag (SPEC-PROCESS §6). */
export const REQ_LINE = /^- (SG-[A-Z]+-\d{3}) \((ubiquitous|state|event|unwanted|optional|complex)\) (.+)$/u;
/** Clause order: Where → While → When/If → the <system> shall <response>. */
export const EARS =
  /^(?:Where .+?, )?(?:While .+?, )?(?:[Ww]hen .+?, |[Ii]f .+?, then )?[Tt]he [A-Za-z][\w -]* shall (?:not )?.+\.$/u;

/** Registered area codes (SPEC-PROCESS §3). */
export const AREAS = new Set([
  'CORE', // SPEC-001 (Result, taxonomy, policy tables)
  'CHAT',
  'MODEL',
  'RELAY',
  'LIMIT',
  'SAFE',
  'MEM',
  'STORE',
  'BACKUP',
  'PRIV',
  'CONSENT',
  'NOTIFY',
  'RITUAL',
  'PATTERN',
  'ERRAND',
  'ONBOARD',
  'BILL',
  'RIG',
  'UI',
  'OBS',
  'GAME',
  'CNS',
  'AGE',
  'AID',
  'POL',
  'SET',
  'LED',
  'EXP',
  'ERS',
  'BAK',
  'TEL',
  'RPT',
  'CRS',
  'LBL',
  // SPEC-023 (guardrails and grounding)
  'GRD',
  'MED',
  'INJ',
  'GPF',
  // SPEC-025 (connectivity and errors)
  'NET',
  'ERR',
]);

export interface SpecFile {
  readonly path: string;
  readonly frontMatter: unknown;
  readonly body: string;
  readonly lines: readonly string[];
}

export function specFiles(): string[] {
  return glob('docs/specs/**/*.md').filter((p) => !p.endsWith('/_TEMPLATE.md'));
}

export function loadSpec(path: string): SpecFile {
  const text = read(path).replaceAll('\r\n', '\n');
  const m = /^---\n([\s\S]*?)\n---\n/u.exec(text);
  const frontMatter: unknown = m?.[1] === undefined ? null : parseYaml(m[1]);
  const body = m ? text.slice(m[0].length) : text;
  return { path, frontMatter, body, lines: text.split('\n') };
}

export function statusOf(spec: SpecFile): string {
  const fm = spec.frontMatter;
  if (typeof fm === 'object' && fm !== null && 'status' in fm && typeof fm.status === 'string')
    return fm.status;
  return 'draft';
}
