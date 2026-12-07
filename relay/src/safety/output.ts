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
 * Invariant (SPEC-008/P4): no released text contains a complete severe lexicon phrase.
 * @complexity time O(n) amortized over the reply (O(chunk) boundary search; O(segment + TAIL) dosing check
 * per release); space O(HOLD_MAX + TAIL)
 * @bounds HOLD_MAX = 480 held chars, TAIL = 96 overlap chars
 */
import { buildTagged } from './l0-build';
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

/** Dosing advice that ends inside `segment` (a match wholly inside the overlap was already released). */
function dosingIn(tail: string, segment: string): boolean {
  const cut = tail.length < TAIL ? 0 : tail.search(/\s/u) + 1;
  const overlap = tail.slice(cut);
  const m = DOSING_ADVICE.exec(`${overlap}${segment}`.replace(APOSTROPHES, "'"));
  return m !== null && m.index + m[0].length > overlap.length;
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
   * whole word. Without `end` (a mid-reply failure or a tool call), the scan state carries on into the
   * continuation.
   */
  flush(end: boolean): ScreenStep {
    if (this.#stopped) return NOTHING;
    const mask = end ? this.#scan.end() : 0;
    return this.#decide(mask, this.#pending.length);
  }

  #decide(mask: number, cut: number): ScreenStep {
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
