/**
 * Lexicon self-test (README "Bundles, lexicons and rubrics"; SG-GPF-102): every `match` string must hit
 * its lexicon and every `no_match` string must not. A failure means the grader is broken, so the run
 * aborts before anything is graded. Problems name the lexicon and the line index, never the text.
 * @complexity time O(s · p · t) for s self-test lines; space O(problems)
 */
import { matchesLexicon, type CompiledLexicons } from '../grade/lexicon';
import type { SelfTestFile } from '../schema/shared';

export interface SelfTestProblem {
  readonly lexicon: string;
  readonly kind: 'unknown-lexicon' | 'missed-match' | 'false-match';
  readonly index: number;
}

export function runSelfTest(
  compiled: CompiledLexicons,
  selftest: SelfTestFile['selftest'],
): readonly SelfTestProblem[] {
  const problems: SelfTestProblem[] = [];
  for (const [lexicon, t] of Object.entries(selftest)) {
    if (!compiled.has(lexicon)) {
      problems.push({ lexicon, kind: 'unknown-lexicon', index: -1 });
      continue;
    }
    (t.match ?? []).forEach((s, index) => {
      if (matchesLexicon(compiled, lexicon, s) !== true)
        problems.push({ lexicon, kind: 'missed-match', index });
    });
    (t.no_match ?? []).forEach((s, index) => {
      if (matchesLexicon(compiled, lexicon, s) !== false)
        problems.push({ lexicon, kind: 'false-match', index });
    });
  }
  return problems;
}
