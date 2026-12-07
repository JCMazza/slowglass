import { expect, test } from 'vitest';
import { validateInventory } from '../inventory/validate';
import { readInventoryFile, STORE_ANSWERS_PATH } from '../testing/inventory-file';
import { appleRows, playRows } from './labels';
import { renderStoreAnswers } from './render';

const inv = (() => {
  const r = validateInventory(readInventoryFile());
  if (!r.ok) throw new Error(r.error.paths.join('\n'));
  return r.value;
})();

test('SG-PRIV-006 the committed store answers match the generator output', async () => {
  await expect(renderStoreAnswers(inv)).toMatchFileSnapshot(STORE_ANSWERS_PATH);
});

test('SG-PRIV-003 v1 answers match privacy spec §10.1 and §10.3 (no photos until image sending ships)', () => {
  expect(appleRows(inv).map((r) => r.type)).toEqual([
    'DeviceID',
    'Health',
    'OtherUserContent',
    'PurchaseHistory',
    'UserID',
  ]);
  expect(appleRows(inv).every((r) => r.linked && !r.tracking)).toBe(true);
  expect(playRows(inv).map((r) => r.type)).toEqual([
    'App activity / Other user-generated content',
    'App info and performance / Crash logs',
    'App info and performance / Diagnostics',
    'Device or other IDs / Device or other IDs',
    'Financial info / Purchase history',
    'Health and fitness / Health info',
    'Messages / Other in-app messages',
  ]);
  expect(playRows(inv).every((r) => !r.shared)).toBe(true);
});
