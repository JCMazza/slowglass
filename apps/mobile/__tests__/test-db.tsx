/**
 * Test-only encrypted-DB stand-in: real SQLite (node:sqlite) behind the SqlDriver port, migrated by the real
 * `bootstrapDb` (v1..latest). `reopen()` closes the driver and opens a new one on the same file, which is how
 * the tests model "the app was killed and started again" (SPEC-030 P4).
 */
import { DatabaseSync } from 'node:sqlite';
import type { SqlDriver } from '@slowglass/core';
import { bootstrapDb } from '@slowglass/storage';
import {
  createFakeDisk,
  createFakeDriver,
  createFakeVault,
  type FakeDisk,
  type FakeVault,
} from '../../../packages/storage/src/testing/index';

export interface TestDb {
  readonly sql: SqlDriver;
  readonly disk: FakeDisk;
  readonly vault: FakeVault;
}

async function openOn(disk: FakeDisk, vault: FakeVault): Promise<TestDb> {
  const sql = createFakeDriver(disk);
  const r = await bootstrapDb({ vault, driver: sql });
  if (!r.ok) throw new Error(`test db did not open: ${r.error.code}`);
  return { sql, disk, vault };
}

export function openTestDb(): Promise<TestDb> {
  return openOn(
    createFakeDisk(() => new DatabaseSync(':memory:')),
    createFakeVault(),
  );
}

export async function reopen(db: TestDb): Promise<TestDb> {
  await db.sql.close();
  return openOn(db.disk, db.vault);
}
