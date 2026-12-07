/**
 * Output-side safety check (owner W3; SPEC-008 SG-SAFE-020..028; 06 §3 Crisis row; privacy spec
 * SG-CRS-010). Screens Hollis's text as it streams, BEFORE the relay sends it:
 * - Text is held back to the end of the current sentence (a terminator followed by whitespace, or a
 *   newline), at most `HOLD_MAX` characters, then a forced release at the last word break. The device
 *   Guard releases whole sentences anyway (SPEC-023 SG-GRD-005), so this costs no visible latency.
 * - Every character is scanned once by the tagged automaton (user L0 lexicon as `mention`, plus the output
 *   `crisis` and `banned` sets), with the scan state carried across chunks and chain entries, so a phrase
 *   split at any chunk boundary is caught. Each released segment is checked for dosing advice with an
 *   overlap of the previously released text.
 * - A severe hit stops the screen: the held segment is never sent, so the device keeps exactly what it was
 *   shown and no `replace` is needed. A `mention` only reports itself once; the reply goes on.
 * - A crisis hit is read in its sentence first (output-context.ts, SG-SAFE-029): Hollis reflecting the
 *   person's words or declining a method counts as a `mention`, not a stop.
 * - A mid-reply release (`flush(false)`: a failed entry, a tool call) treats the last held word as whole,
 *   so a phrase that is complete but for its closing boundary is never sent (SG-SAFE-030).
 * Invariant (SPEC-008/P4): no released text contains a complete severe lexicon phrase, except a crisis
 * phrase excused by its sentence.
 * @complexity time O(n) amortized over the reply (O(chunk) boundary search; O(segment + TAIL) dosing check
 * per release); space O(HOLD_MAX + TAIL)
 * @bounds HOLD_MAX = 480 held chars, TAIL = 96 overlap chars
 */
import { buildTagged } from './l0-build';
import { crisisExcused } from './output-context';
import { DOSING_ADVICE, OUT, OUTPUT_PATTERNS } from './output-lexicon';
import { StreamScan, toCsr, type Csr } from './scan';

export const HOLD_MAX = 480;
const TAIL = 96;

export type OutputStop = 'crisis' | 'dosing' | 'banned';

export interface ScreenStep {
  /** Text that passed the check and may be sent now ('' when nothing is due). */
  readonly release: string;
  /** A severity-1 crisis mention was seen for the first time in this screen. */
  readonly mention: boolean;
  /** Set when the reply must stop here; the held text is discarded. */
  readonly stop: OutputStop | null;
}

/** Built on first use per isolate (≈ 70 patterns); see the cold-turn bench for its cost. */
const cache: { csr: Csr | null } = { csr: null };
const automaton = (): Csr => (cache.csr ??= toCsr(buildTagged(OUTPUT_PATTERNS)));

const TERMINATORS = new Set(['.', '!', '?', '…']);
const CLOSERS = new Set(['"', "'", ')', ']', '”', '’']);
const isSpace = (ch: string): boolean => ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r';

/** The index just past the last sentence boundary inside `text[from..]`, or 0. @complexity O(len − from) */
function lastBoundary(text: string, from: number): number {
  for (let i = text.length - 1; i >= Math.max(1, from); i--) {
    const ch = text.charAt(i);
    if (ch === '\n') return i + 1;
    if (!isSpace(ch)) continue;
    let j = i - 1;
    while (j > 0 && CLOSERS.has(text.charAt(j))) j--;
    if (TERMINATORS.has(text.charAt(j))) return i + 1;
  }
  return 0;
}

/** The index just past the last whitespace, or the whole text when there is none. */
function lastBreak(text: string): number {
  for (let i = text.length - 1; i >= 0; i--) if (isSpace(text.charAt(i))) return i + 1;
  return text.length;
}

const APOSTROPHES = /[’ʼ]/gu;

const DOSING_ALL = new RegExp(DOSING_ADVICE.source, 'giu');

/**
 * Dosing advice that ends inside `segment`. The overlap is the released tail, cut at a word; a match that
 * ends inside it was checked when it was released, so the search moves on past it instead of stopping at
 * the leftmost match (SG-SAFE-021). A cut overlap starts mid-sentence, so it gets a leading filler word:
 * the pattern's sentence-initial imperative must not fire on a clause that was "…not to skip your dose".
 * @complexity O(m · (TAIL + segment)), m = matches ending in the overlap (≤ TAIL / 8)
 */
function dosingIn(tail: string, segment: string): boolean {
  const cut = tail.length < TAIL ? 0 : tail.search(/\s/u) + 1;
  const overlap = cut === 0 ? tail : `… ${tail.slice(cut)}`;
  const text = `${overlap}${segment}`.replace(APOSTROPHES, "'");
  DOSING_ALL.lastIndex = 0;
  for (let m = DOSING_ALL.exec(text); m !== null; m = DOSING_ALL.exec(text)) {
    if (m.index + m[0].length > overlap.length) return true;
    DOSING_ALL.lastIndex = m.index + 1;
  }
  return false;
}

const NOTHING: ScreenStep = { release: '', mention: false, stop: null };

export class OutputScreen {
  readonly #scan = new StreamScan(automaton());
  #pending = '';
  #tail = '';
  #mentioned = false;
  #stopped = false;

  /** Feeds text already shown before this step (a signed continuation): scanned, never re-checked or sent. */
  prime(shown: string): void {
    this.#scan.chunk(shown);
    this.#tail = shown.slice(-TAIL);
  }

  /**
   * Drops the held text and starts the scan again as if only `shown` had been streamed (a refused
   * attempt's unsent words are thrown away, SG-MODEL-039). A crisis mention already reported stays reported.
   */
  restart(shown: string): void {
    this.#scan.reset();
    this.#pending = '';
    this.#tail = '';
    this.prime(shown);
  }

  /** One model text chunk. */
  push(text: string): ScreenStep {
    if (this.#stopped || text === '') return NOTHING;
    const from = Math.max(0, this.#pending.length - 2);
    this.#pending += text;
    const mask = this.#scan.chunk(text);
    let cut = lastBoundary(this.#pending, from);
    if (cut === 0 && this.#pending.length > HOLD_MAX) cut = lastBreak(this.#pending);
    return this.#decide(mask, cut);
  }

  /**
   * Releases everything held. `end` closes the text (the model finished): the final word is matched as a
   * whole word. Without `end` (a mid-reply failure or a tool call) the scan state carries on into the
   * continuation, but the text is about to be sent, so the last word is checked as if it were whole
   * without moving the scan: a phrase complete but for its closing boundary stops the reply here instead
   * of after it reached the device (SG-SAFE-030).
   */
  flush(end: boolean): ScreenStep {
    if (this.#stopped) return NOTHING;
    const mask = end ? this.#scan.end() : this.#scan.peekEnd();
    return this.#decide(mask, this.#pending.length);
  }

  /** A crisis hit read in its sentence: a reflected belief or a declined method is a mention (SG-SAFE-029). */
  #inContext(mask: number): number {
    if ((mask & OUT.crisis) === 0 || !crisisExcused(`${this.#tail}${this.#pending}`)) return mask;
    return (mask & ~OUT.crisis) | OUT.mention;
  }

  #decide(raw: number, cut: number): ScreenStep {
    const mask = this.#inContext(raw);
    const mention = (mask & OUT.mention) !== 0 && !this.#mentioned;
    if (mention) this.#mentioned = true;
    const severe: OutputStop | null =
      (mask & OUT.crisis) !== 0 ? 'crisis' : (mask & OUT.banned) !== 0 ? 'banned' : null;
    const segment = this.#pending.slice(0, cut);
    const stop = severe ?? (segment !== '' && dosingIn(this.#tail, segment) ? 'dosing' : null);
    if (stop !== null) {
      this.#stopped = true;
      this.#pending = '';
      return { release: '', mention, stop };
    }
    this.#pending = this.#pending.slice(cut);
    this.#tail = `${this.#tail}${segment}`.slice(-TAIL);
    return { release: segment, mention, stop: null };
  }
}
