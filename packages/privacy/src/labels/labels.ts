/**
 * Store answers from the inventory (SPEC-029 SG-PRIV-003, 004; privacy spec §10). Only `v1` items count.
 * Items that map to the same store data type fold as: collected if any, linked/shared if any, ephemeral
 * and optional only if all, purposes as the union. Rows and purposes are sorted, so the output does not
 * depend on item order (SPEC-029/P3).
 * @complexity time O(n log n) for n items; space O(n)
 */
import type { AppleDeclaration, Inventory, InventoryItem, PlayDeclaration } from '../inventory/schema';
import type { AppleDataType, ApplePurpose, PlayDataType, PlayPurpose } from '../inventory/store-types';

export interface AppleRow {
  readonly type: AppleDataType;
  readonly linked: boolean;
  readonly tracking: boolean;
  readonly purposes: readonly ApplePurpose[];
  readonly items: readonly string[];
}

export interface PlayRow {
  readonly type: PlayDataType;
  readonly shared: boolean;
  readonly ephemeral: boolean;
  readonly optional: boolean;
  readonly purposes: readonly PlayPurpose[];
  readonly items: readonly string[];
}

export interface StoreAnswers {
  readonly apple: readonly AppleRow[];
  readonly play: readonly PlayRow[];
  readonly playGlobal: Inventory['play'];
}

const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const union = <T extends string>(a: readonly T[], b: readonly T[]): T[] =>
  [...new Set([...a, ...b])].sort(byString);

function foldBy<D extends { readonly type: string }, R extends { readonly type: string }>(
  pairs: readonly (readonly [string, D])[],
  first: (id: string, d: D) => R,
  merge: (row: R, id: string, d: D) => R,
): R[] {
  const rows = new Map<string, R>();
  for (const [id, d] of pairs) {
    const prev = rows.get(d.type);
    rows.set(d.type, prev === undefined ? first(id, d) : merge(prev, id, d));
  }
  return [...rows.values()].sort((a, b) => byString(a.type, b.type));
}

const live = (inv: Inventory): InventoryItem[] => inv.items.filter((i) => i.status === 'v1');

export function appleRows(inv: Inventory): AppleRow[] {
  const pairs = live(inv).flatMap((i) => (i.apple === null ? [] : [[i.id, i.apple] as const]));
  return foldBy<AppleDeclaration, AppleRow>(
    pairs,
    (id, d) => ({
      type: d.type,
      linked: d.linked,
      tracking: d.tracking,
      purposes: union([], d.purposes),
      items: [id],
    }),
    (r, id, d) => ({
      type: r.type,
      linked: r.linked || d.linked,
      tracking: r.tracking || d.tracking,
      purposes: union(r.purposes, d.purposes),
      items: union(r.items, [id]),
    }),
  );
}

export function playRows(inv: Inventory): PlayRow[] {
  const pairs = live(inv).flatMap((i) => (i.play === null ? [] : [[i.id, i.play] as const]));
  return foldBy<PlayDeclaration, PlayRow>(
    pairs,
    (id, d) => ({
      type: d.type,
      shared: d.shared,
      ephemeral: d.ephemeral,
      optional: d.optional,
      purposes: union([], d.purposes),
      items: [id],
    }),
    (r, id, d) => ({
      type: r.type,
      shared: r.shared || d.shared,
      ephemeral: r.ephemeral && d.ephemeral,
      optional: r.optional && d.optional,
      purposes: union(r.purposes, d.purposes),
      items: union(r.items, [id]),
    }),
  );
}

export function storeAnswers(inv: Inventory): StoreAnswers {
  return { apple: appleRows(inv), play: playRows(inv), playGlobal: inv.play };
}

/** `expo.ios.privacyManifests` collected-data block (privacy spec §10.2). Accessed-API reasons come from
 * the dependency scan in `store-check.ts`, not from here. */
export function privacyManifest(rows: readonly AppleRow[]): {
  NSPrivacyTracking: false;
  NSPrivacyTrackingDomains: readonly string[];
  NSPrivacyCollectedDataTypes: readonly Record<string, unknown>[];
} {
  return {
    NSPrivacyTracking: false,
    NSPrivacyTrackingDomains: [],
    NSPrivacyCollectedDataTypes: rows.map((r) => ({
      NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${r.type}`,
      NSPrivacyCollectedDataTypeLinked: r.linked,
      NSPrivacyCollectedDataTypeTracking: r.tracking,
      NSPrivacyCollectedDataTypePurposes: r.purposes.map((p) => `NSPrivacyCollectedDataTypePurpose${p}`),
    })),
  };
}
