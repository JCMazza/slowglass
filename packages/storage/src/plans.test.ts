/** The bootstrap's two decision tables, checked exhaustively and by property (SPEC-009 §4). */
import { DatabaseSync } from 'node:sqlite';
import { fc, test } from '@fast-check/vitest';
import { describe, expect } from 'vitest';
import type { StorageError } from '@slowglass/core';
import { bootstrapDb } from './bootstrap';
import { MIGRATIONS } from './migrations/index';
import { planKey, planSchema, type DbPresence, type KeyRead } from './plans';
import { createFakeDisk, createFakeDriver, createFakeFiles, createFakeVault } from './testing/index';

const failure: StorageError = { kind: 'storage', code: 'DeviceLocked' };
const reads: readonly KeyRead[] = [
  { kind: 'present' },
  { kind: 'absent' },
  { kind: 'malformed' },
  { kind: 'failed', error: failure },
];
const presences: readonly DbPresence[] = ['exists', 'absent', 'unknown'];

describe('planKey', () => {
  test.prop([fc.constantFrom(...reads), fc.constantFrom(...presences)])(
    'SG-STORE-014 SG-STORE-021 SPEC-009/P3 an existing DB never gets a new key, and a key-store failure never creates one',
    (read, db) => {
      const plan = planKey(read, db);
      if (db === 'exists')
        expect(['create-first-run', 'create-then-verify', 'replace-reinstall']).not.toContain(plan.kind);
      if (read.kind === 'failed') expect(plan).toEqual({ kind: 'refuse', error: failure });
    },
  );

  test('SG-STORE-013 SG-STORE-014 SG-STORE-019 the full table', () => {
    const table = reads.flatMap((r) => presences.map((p) => `${r.kind}/${p}→${planKey(r, p).kind}`));
    expect(table).toEqual([
      'present/exists→open-existing',
      'present/absent→replace-reinstall',
      'present/unknown→open-existing',
      'absent/exists→refuse',
      'absent/absent→create-first-run',
      'absent/unknown→create-then-verify',
      'malformed/exists→refuse',
      'malformed/absent→replace-reinstall',
      'malformed/unknown→refuse',
      'failed/exists→refuse',
      'failed/absent→refuse',
      'failed/unknown→refuse',
    ]);
  });
});

describe('planSchema', () => {
  test.prop([fc.nat(50), fc.option(fc.nat(60), { nil: null }), fc.integer({ min: 1, max: 50 })])(
    'SG-STORE-012 SG-STORE-018 never plans a downgrade; opens newer only when min_compatible allows',
    (v, minCompat, latest) => {
      const p = planSchema(v, minCompat, latest);
      if (p.kind === 'migrate') expect(p.from).toBeLessThan(latest);
      if (v > latest)
        expect(p.kind).toBe(minCompat !== null && minCompat <= latest ? 'newer-compatible' : 'too-new');
      if (v === latest) expect(p.kind).toBe('current');
    },
  );
});

type Cmd = 'open-latest' | 'open-older' | 'open-broken' | 'lose-key';

describe('SPEC-009/P2 model-based', () => {
  test.prop(
    [
      fc.array(fc.constantFrom<Cmd>('open-latest', 'open-older', 'open-broken', 'lose-key'), {
        maxLength: 12,
      }),
    ],
    {
      numRuns: 60,
    },
  )(
    'SG-STORE-009 SG-STORE-012 SG-STORE-014 user_version never decreases and a canary row written once always survives',
    async (cmds) => {
      const disk = createFakeDisk(() => new DatabaseSync(':memory:'));
      const vault = createFakeVault();
      const driver = createFakeDriver(disk);
      const deps = { vault, driver, files: createFakeFiles(disk) };
      const broken = {
        version: MIGRATIONS.length + 1,
        name: 'broken',
        minCompatible: 1,
        statements: ['CREATE TABLE y (a INTEGER) STRICT', 'NOT SQL'],
      };
      let last = 0;
      let canary = false;
      for (const c of cmds) {
        if (c === 'lose-key') vault.keys.clear();
        const migrations =
          c === 'open-older'
            ? MIGRATIONS.slice(0, 2)
            : c === 'open-broken'
              ? [...MIGRATIONS, broken]
              : MIGRATIONS;
        if (c !== 'lose-key') await bootstrapDb({ ...deps, migrations });
        const db = disk.db;
        if (db === null) continue;
        const v = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
        expect(v).toBeGreaterThanOrEqual(last);
        last = v;
        if (!canary && v >= 2) {
          db.prepare("INSERT INTO setting (key, value_json, updated_at) VALUES ('canary', '1', 1)").run();
          canary = true;
        }
        if (canary) expect(db.prepare("SELECT key FROM setting WHERE key = 'canary'").get()).toBeTruthy();
      }
    },
  );
});
