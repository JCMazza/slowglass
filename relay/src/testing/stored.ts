/** Reads an install's stored row from inside its Durable Object (test-only: lives under testing/). */
import { runInDurableObject } from 'cloudflare:test';
import { parseJsonAt } from '@slowglass/core';
import { InstallState } from '../admission/bucket/index';
import type { Env } from '../core/env';

/** The row, or null when the install has none (or its table does not exist yet). */
export const storedInstall = (ns: Env['INSTALL'], iid: string): Promise<InstallState | null> =>
  runInDurableObject(ns.getByName(iid), (_do, state) => {
    const sql = state.storage.sql;
    const tables = sql.exec("SELECT name FROM sqlite_master WHERE name = 'install_state'").toArray();
    if (tables.length === 0) return null;
    const text = sql.exec('SELECT state FROM install_state WHERE id = 1').toArray()[0]?.['state'];
    if (typeof text !== 'string') return null;
    const parsed = parseJsonAt(InstallState, text, 'db');
    return parsed.ok ? parsed.value : null;
  });
