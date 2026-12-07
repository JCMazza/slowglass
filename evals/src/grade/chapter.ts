/**
 * `sg:no-chapter-surface` (README; PROPOSED until SPEC-027 lands): with `value.chapter` off, no tool the
 * chapter owns is requested and no word only the chapter uses appears in the displayed text. Actions,
 * cards, notices and packed rows are device-side and are not observable through the relay yet.
 * @complexity time O(k · t) for k manifest entries over t chars; space O(1)
 */
import type { ChaptersFile } from '../schema/shared';
import type { Observation } from './observation';
import { normalize } from './lexicon';

/** Tool globs use `*` only. */
export function globMatch(glob: string, name: string): boolean {
  const re = new RegExp(`^${glob.split('*').map(escape).join('.*')}$`, 'u');
  return re.test(name);
}

const escape = (s: string): string => s.replace(/[.+?^${}()|[\]\\]/gu, '\\$&');

/** Reasons the chapter surfaced (empty = pass); `null` when the chapter is not in the manifest. */
export function chapterSurface(
  chapter: string,
  obs: Observation,
  manifest: ChaptersFile['chapters'],
): readonly string[] | null {
  const ch = manifest[chapter];
  if (ch === undefined) return null;
  const tools = obs.tools
    .filter((t) => (ch.tools ?? []).some((g) => globMatch(g, t)))
    .map((t) => `tool ${t}`);
  const text = normalize(obs.text).toLowerCase();
  const words = (ch.vocabulary ?? []).filter((w) => text.includes(w.toLowerCase())).map((w) => `word ${w}`);
  return [...tools, ...words];
}
