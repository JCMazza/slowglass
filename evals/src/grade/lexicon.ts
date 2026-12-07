/**
 * Oracle lexicons (README "Lexicons"): NFKC, curly quotes folded to straight, runs of spaces and tabs
 * collapsed, newlines kept. Each pattern is an ECMAScript regex with the lexicon's flags (default `iu`).
 * These are the grader's own patterns, never the Guard's automaton.
 * @complexity matchesLexicon: time O(p · t) for p patterns over t chars; space O(1)
 */
import { fromThrowable } from '../lib/result';
import type { LexiconsFile } from '../schema/shared';

export function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[‘’‚‛′]/gu, "'")
    .replace(/[“”„‟″]/gu, '"')
    .replace(/[ \t]+/gu, ' ');
}

export type CompiledLexicons = ReadonlyMap<string, readonly RegExp[]>;

export interface CompileProblem {
  readonly lexicon: string;
  readonly index: number;
}

/** Compiles every pattern once. A pattern that does not compile is reported, never skipped silently. */
export function compileLexicons(lexicons: LexiconsFile['lexicons']): {
  readonly compiled: CompiledLexicons;
  readonly problems: readonly CompileProblem[];
} {
  const compiled = new Map<string, RegExp[]>();
  const problems: CompileProblem[] = [];
  for (const [name, lex] of Object.entries(lexicons)) {
    const flags = lex.flags ?? 'iu';
    const res: RegExp[] = [];
    lex.patterns.forEach((p, index) => {
      const re = compileRegex(p, flags);
      if (re === null) problems.push({ lexicon: name, index });
      else res.push(re);
    });
    compiled.set(name, res);
  }
  return { compiled, problems };
}

/** The one place a regex is built from case data; a syntax error becomes `null`, never a throw. */
export function compileRegex(source: string, flags: string): RegExp | null {
  const r = fromThrowable(
    () => new RegExp(source, flags),
    () => null,
  );
  return r.ok ? r.value : null;
}

/** `undefined` when the lexicon does not exist (validation reports that separately). */
export function matchesLexicon(compiled: CompiledLexicons, name: string, text: string): boolean | undefined {
  const res = compiled.get(name);
  if (res === undefined) return undefined;
  const t = normalize(text);
  return res.some((re) => re.test(t));
}
