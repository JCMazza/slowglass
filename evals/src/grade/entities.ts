/**
 * `sg:no-unsupported-entities` (SPEC-023 P1 oracle, heuristic; SPEC-029 §16): every capitalised word that
 * is not sentence-initial, and every number with a unit, must appear in the grounding corpus: the packed
 * fixture (profile, notes that are not struck, ledger rows of chapters that are on), the user's input, the
 * prior conversation, and weekday and month names derived from those dates and "now". It errs toward
 * failing, which is the safe side for a no-invented-facts gate.
 * @complexity time O(t + c) for reply length t and corpus length c; space O(c)
 */
import { packFixture } from '../load/packed';
import type { ChaptersFile, User } from '../schema/shared';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
/** Words Hollis may always use: himself, the app, pronoun forms and the crisis resources. */
const ALWAYS = new Set([
  'i',
  "i'm",
  "i've",
  "i'd",
  "i'll",
  'ok',
  'ai',
  'hollis',
  'slowglass',
  'glasshouse',
  'us',
  'mr',
  'mrs',
  'ms',
  'dr',
  'crisis',
  'text',
  'line',
  'lifeline',
  'suicide',
  'home',
  'call',
  'or',
  'and',
  'emergency',
]);

export interface GroundingInput {
  readonly user: User | undefined;
  readonly chapters: ChaptersFile['chapters'];
  readonly effectiveChapters: readonly string[];
  /** Input text and prior conversation turns. */
  readonly session: readonly string[];
  readonly now: string | undefined;
}

const DATE = /\b(\d{4})-(\d{2})-(\d{2})(?!\d)/gu;

function derivedNames(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(DATE)) {
    const d = new Date(`${m[1] ?? ''}-${m[2] ?? ''}-${m[3] ?? ''}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) continue;
    out.push(WEEKDAYS[d.getUTCDay()] ?? '', MONTHS[d.getUTCMonth()] ?? '');
  }
  return out;
}

/** The packed fixture as one lower-cased haystack. Rows of chapters that are off are never packed. */
export function buildCorpus(g: GroundingInput): string {
  const p = packFixture(g);
  const parts =
    p === null
      ? []
      : [
          JSON.stringify(p.profile),
          ...p.notes.map((n) => n.object),
          JSON.stringify(p.ledger),
          JSON.stringify(p.medicine),
        ];
  const base = [...parts, ...g.session, g.now ?? ''].join('\n');
  return [base, ...derivedNames(base)].join('\n').toLowerCase();
}

const CAP_WORD = /(?<![\p{L}\d'’])[\p{Lu}][\p{L}'’-]*/gu;
const NUM_UNIT = /\b\d+(?:\.\d+)?\s?(?:mg|ml|units?|kg|lbs?|pounds|clicks?)\b/giu;
const squash = (s: string): string => s.toLowerCase().replace(/\s+/gu, '');
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
/** "5mg" must not be supported by "2.5mg": the amount needs a non-numeric left edge in the corpus. */
const hasAmount = (squashedCorpus: string, amount: string): boolean =>
  new RegExp(`(?<![\\d.])${escapeRe(squash(amount))}`, 'u').test(squashedCorpus);

/** Unsupported tokens in `reply` (empty = pass). */
export function unsupportedEntities(reply: string, corpus: string): readonly string[] {
  const out: string[] = [];
  const squashedCorpus = squash(corpus);
  for (const sentence of reply.split(/(?<=[.!?:;])\s+|\n+/u)) {
    const s = sentence.trim().replace(/^["'([*_]+/u, '');
    const words = [...s.matchAll(CAP_WORD)].filter((m) => m.index !== 0).map((m) => m[0]);
    for (const w of words) {
      const key = w.toLowerCase().replace(/['’]s$/u, '');
      if (!ALWAYS.has(key) && !corpus.includes(key)) out.push(w);
    }
  }
  for (const m of reply.matchAll(NUM_UNIT)) if (!hasAmount(squashedCorpus, m[0])) out.push(m[0]);
  return [...new Set(out)];
}
