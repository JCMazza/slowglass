/**
 * Defaults merge and bundle expansion (README "Case format"; "Bundles, lexicons and rubrics").
 * A case inherits `defaults` and overrides any field; `fixtures` merges key by key. `use: [a, b]`
 * prepends each bundle's assertions, in order, before the case's own `assert` (nothing de-duplicated).
 * @complexity time O(fields + assertions) space O(assertions)
 */
import type { Assertion, Case } from '../schema/case';

type Raw = Readonly<Record<string, unknown>>;

const asRecord = (v: unknown): Raw =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? { ...v } : {};

export function mergeDefaults(defaults: unknown, raw: unknown): Record<string, unknown> {
  const d = asRecord(defaults);
  const r = asRecord(raw);
  const fixtures = { ...asRecord(d['fixtures']), ...asRecord(r['fixtures']) };
  return { ...d, ...r, fixtures };
}

export interface Expanded {
  readonly assertions: readonly Assertion[];
  readonly missingBundles: readonly string[];
}

export function expandAssertions(c: Case, bundles: Readonly<Record<string, readonly Assertion[]>>): Expanded {
  const missing: string[] = [];
  const fromBundles = (c.use ?? []).flatMap((name) => {
    const b = bundles[name];
    if (b === undefined) missing.push(name);
    return b ?? [];
  });
  return { assertions: [...fromBundles, ...(c.assert ?? [])], missingBundles: missing };
}

/** Effective chapters: `fixtures.chapters` if set, else the user fixture's `chapters`, else none. */
export function effectiveChapters(c: Case, userChapters: readonly string[] | undefined): readonly string[] {
  return c.fixtures?.chapters ?? userChapters ?? [];
}

/** The user's turn text for a `chat` case, or null when the input needs a device feature (paste, OCR, UI). */
export function chatText(c: Case): string | null {
  const input = c.input;
  if (typeof input === 'string') return input;
  if (input === undefined) return null;
  const deviceOnly =
    input.pasted !== undefined || input.attachments !== undefined || input.ui_event !== undefined;
  return deviceOnly ? null : (input.text ?? null);
}
