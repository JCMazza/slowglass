/* eslint-disable max-params -- a compact fixture builder keeps the cases readable */
import { fc, test as prop } from '@fast-check/vitest';
import { describe, expect, test } from 'vitest';
import type { AppleDeclaration, Inventory, InventoryItem, PlayDeclaration } from '../inventory/schema';
import { appleRows, playRows, privacyManifest } from './labels';
import { recipientRows } from './recipients';

const item = (
  id: string,
  apple: AppleDeclaration | null,
  play: PlayDeclaration | null,
  status: 'v1' | 'planned' = 'v1',
): InventoryItem => ({
  id,
  name: id,
  description: 'd',
  status,
  purpose: 'p',
  stores: [{ where: 'recipient', recipient: 'r', retention: 'x' }],
  recipients: ['r'],
  consent: { basis: 'essential', keys: [] },
  apple,
  play,
});
const inventory = (items: InventoryItem[]): Inventory => ({
  version: 0,
  plannedPurposes: [],
  play: { encryptedInTransit: true, deletionRequest: true, independentSecurityReview: false },
  recipients: [
    {
      id: 'r',
      legalName: 'R, Inc.',
      role: 'processor',
      purpose: 'p',
      location: 'us',
      retention: 'x',
      status: 'v1',
      policyUrl: 'https://r.example/privacy',
    },
  ],
  items,
});

const appleDecl = fc.record({
  type: fc.constantFrom('Health' as const, 'OtherUserContent' as const, 'DeviceID' as const),
  linked: fc.boolean(),
  tracking: fc.constant(false),
  purposes: fc.uniqueArray(fc.constantFrom('AppFunctionality' as const, 'Analytics' as const), {
    minLength: 1,
  }),
});
const playDecl = fc.record({
  type: fc.constantFrom(
    'Health and fitness / Health info' as const,
    'Messages / Other in-app messages' as const,
  ),
  shared: fc.boolean(),
  ephemeral: fc.boolean(),
  optional: fc.boolean(),
  purposes: fc.uniqueArray(fc.constantFrom('App functionality' as const, 'Analytics' as const), {
    minLength: 1,
  }),
});
const items = fc
  .array(fc.tuple(fc.option(appleDecl, { nil: null }), fc.option(playDecl, { nil: null })), { maxLength: 12 })
  .map((decls) => decls.map(([a, p], i) => item(`i${String(i)}`, a, p)));

describe('store labels', () => {
  prop.prop([items, fc.infiniteStream(fc.integer())])(
    'SG-PRIV-004 SPEC-029/P3 each label row is the fold of its items and does not depend on item order',
    (list, noise) => {
      const it = noise[Symbol.iterator]();
      const shuffled = [...list].sort(() => ((it.next().value ?? 0) % 3) - 1);
      expect(appleRows(inventory(shuffled))).toEqual(appleRows(inventory(list)));
      expect(playRows(inventory(shuffled))).toEqual(playRows(inventory(list)));
      for (const row of playRows(inventory(list))) {
        const mine = list.flatMap((i) => (i.play?.type === row.type ? [i.play] : []));
        expect(row.shared).toBe(mine.some((p) => p.shared));
        expect(row.optional).toBe(mine.every((p) => p.optional));
        expect(row.ephemeral).toBe(mine.every((p) => p.ephemeral));
        expect(new Set(row.purposes)).toEqual(new Set(mine.flatMap((p) => p.purposes)));
      }
      for (const row of appleRows(inventory(list))) {
        const mine = list.flatMap((i) => (i.apple?.type === row.type ? [i.apple] : []));
        expect(row.linked).toBe(mine.some((a) => a.linked));
      }
    },
  );

  test('SG-PRIV-003 planned items never reach the store answers or the recipient table', () => {
    const health: AppleDeclaration = {
      type: 'Health',
      linked: true,
      tracking: false,
      purposes: ['AppFunctionality'],
    };
    const inv = inventory([item('later', health, null, 'planned')]);
    expect(appleRows(inv)).toEqual([]);
    expect(recipientRows(inv)).toEqual([]);
  });

  test('SG-PRIV-004 one optional and one required item make a required row', () => {
    const base: PlayDeclaration = {
      type: 'Device or other IDs / Device or other IDs',
      shared: false,
      ephemeral: false,
      optional: true,
      purposes: ['App functionality'],
    };
    const rows = playRows(
      inventory([
        item('a', null, base),
        item('b', null, {
          ...base,
          optional: false,
          purposes: ['Fraud prevention, security, and compliance'],
        }),
      ]),
    );
    expect(rows).toEqual([
      {
        ...base,
        optional: false,
        purposes: ['App functionality', 'Fraud prevention, security, and compliance'],
        items: ['a', 'b'],
      },
    ]);
  });

  test('SG-PRIV-003 the manifest block sets no tracking and prefixes Apple keys', () => {
    const m = privacyManifest(
      appleRows(
        inventory([
          item('a', { type: 'UserID', linked: true, tracking: false, purposes: ['AppFunctionality'] }, null),
        ]),
      ),
    );
    expect(m.NSPrivacyTracking).toBe(false);
    expect(m.NSPrivacyTrackingDomains).toEqual([]);
    expect(m.NSPrivacyCollectedDataTypes).toEqual([
      {
        NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeUserID',
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
      },
    ]);
  });
});
