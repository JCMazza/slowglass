/**
 * Copy lookup (SPEC-030 SG-ONBOARD-006). One bundled locale for v0 (en-US); the catalogue is static so the
 * crisis copy needs no I/O. `{name}` placeholders are replaced from `vars`; a missing var leaves the braces,
 * which the catalogue test catches. @complexity time O(|string| + |vars|) space O(|string|)
 */
import { EN_US, type CopyKey } from './en-us';

export type CopyVars = Readonly<Record<string, string | number>>;

export const LOCALE = 'en-US' as const;

export function t(key: CopyKey, vars?: CopyVars): string {
  const raw: string = EN_US[key];
  if (vars === undefined) return raw;
  return raw.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const v = vars[name];
    return v === undefined ? whole : String(v);
  });
}

/** True when `key` is a catalogue key (for keys built from data, e.g. `age.month.${n}`). */
export function isCopyKey(key: string): key is CopyKey {
  return Object.hasOwn(EN_US, key);
}
