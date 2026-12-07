import { PURPOSES } from '@slowglass/contracts';
import { describe, expect, test } from 'vitest';
import { readInventoryFile } from '../testing/inventory-file';
import type { Inventory, InventoryItem } from './schema';
import { inventoryProblems, validateInventory } from './validate';

function committed(): Inventory {
  const r = validateInventory(readInventoryFile());
  if (!r.ok) throw new Error(r.error.paths.join('\n'));
  return r.value;
}

const withItem = (inv: Inventory, patch: Partial<InventoryItem>): Inventory => {
  const [first, ...rest] = inv.items;
  if (first === undefined) throw new Error('empty inventory');
  return { ...inv, items: [{ ...first, ...patch }, ...rest] };
};

describe('privacy inventory', () => {
  test('SG-PRIV-001 the committed inventory validates, and every item names locations, purpose, retention and consent', () => {
    const inv = committed();
    for (const item of inv.items) {
      expect(item.stores.length).toBeGreaterThan(0);
      expect(item.purpose.length).toBeGreaterThan(0);
      expect(item.stores.every((s) => s.retention.length > 0)).toBe(true);
      if (item.consent.basis === 'consent') expect(item.consent.keys.length).toBeGreaterThan(0);
    }
  });

  test('SG-PRIV-001 every cloud consent purpose in contracts has an inventory item', () => {
    const inv = committed();
    const used = new Set(inv.items.flatMap((i) => i.consent.keys.map((k) => k.slice(0, k.lastIndexOf(':')))));
    expect(PURPOSES.filter((p) => !used.has(p))).toEqual([
      'ai.cloud.context.shotlog',
      'ai.cloud.context.checkins',
    ]);
  });

  test('SG-PRIV-001 planned Life Chapter health data and the taste log are listed and never v1', () => {
    const inv = committed();
    const planned = inv.items.filter((i) => i.status === 'planned').map((i) => i.id);
    expect(planned).toEqual(
      expect.arrayContaining(['glp1.shotlog', 'glp1.checkins', 'taste.log', 'taste.lookup']),
    );
    expect(inv.items.filter((i) => i.chapter !== undefined).every((i) => i.status === 'planned')).toBe(true);
  });

  test('SG-PRIV-002 an undeclared recipient, purpose or store data type is a validation error', () => {
    const inv = committed();
    expect(inventoryProblems(withItem(inv, { recipients: ['nobody'] }))).toContain(
      'items[chat.messages].recipients: undeclared recipient nobody',
    );
    expect(
      inventoryProblems(
        withItem(inv, { consent: { basis: 'consent', keys: ['ai.cloud.context.glp1:anthropic'] } }),
      ),
    ).toContain('items[chat.messages].consent: undeclared purpose ai.cloud.context.glp1');
    const raw = readInventoryFile();
    const badType = JSON.parse(JSON.stringify(raw).replace('"OtherUserContent"', '"Horoscope"')) as unknown;
    const r = validateInventory(badType);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.paths.some((p) => p.endsWith('apple.type'))).toBe(true);
  });

  test('SG-PRIV-002 a recipient store must name a recipient that the item lists', () => {
    const inv = committed();
    const stores = [{ where: 'recipient' as const, recipient: 'sentry', retention: 'x' }];
    expect(inventoryProblems(withItem(inv, { stores }))).toContain(
      'items[chat.messages].stores.0: sentry missing from recipients',
    );
  });

  test('SG-PRIV-005 an item that declares tracking is a validation error', () => {
    const inv = committed();
    const apple = {
      type: 'OtherUserContent' as const,
      linked: true,
      tracking: true,
      purposes: ['AppFunctionality' as const],
    };
    const r = validateInventory(withItem(inv, { apple }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.paths).toContain('items[chat.messages].apple: tracking is never allowed');
  });
});
