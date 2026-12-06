/**
 * The local consent ledger (privacy spec §6.2). Append-only; `at` is INTEGER epoch ms UTC.
 * The DDL is owned here so W2's migrations and W6's ledger logic share one definition.
 */
import * as z from 'zod';
import { ConsentEventId, EpochMs } from '../ids';
import { ConsentSurface, Decision, Purpose } from './purpose';

export const ConsentEventRow = z
  .strictObject({
    id: ConsentEventId,
    purpose: Purpose,
    recipient_id: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .nullable(),
    decision: Decision,
    /** sha256 hex of the consent copy shown. */
    notice_version: z.string().regex(/^[0-9a-f]{64}$/),
    /** semver of the policy shown. */
    policy_version: z.string().regex(/^\d+\.\d+\.\d+$/),
    surface: ConsentSurface,
    at: EpochMs,
    locale: z.string().min(2).max(35),
  })
  .readonly();
export type ConsentEventRow = z.infer<typeof ConsentEventRow>;

export const CONSENT_EVENT_DDL = `CREATE TABLE consent_event(
  id TEXT PRIMARY KEY,
  purpose TEXT NOT NULL,
  recipient_id TEXT,
  decision TEXT NOT NULL CHECK(decision IN('granted','declined','withdrawn')),
  notice_version TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  surface TEXT NOT NULL CHECK(surface IN('onboarding','settings','jit','reconsent')),
  at INTEGER NOT NULL,
  locale TEXT NOT NULL
) STRICT;
CREATE INDEX consent_latest ON consent_event(purpose, recipient_id, at DESC);`;

export const PRIVACY_SIDE_TABLES_DDL = `CREATE TABLE disclosure_daily(
  day TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  purpose_mask INTEGER NOT NULL,
  turns INTEGER NOT NULL,
  PRIMARY KEY(day, recipient_id)
) STRICT, WITHOUT ROWID;
CREATE TABLE crisis_tally(day TEXT PRIMARY KEY, count INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0) STRICT;
CREATE TABLE report_receipt(code TEXT PRIMARY KEY, at INTEGER NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL) STRICT;
CREATE TABLE privacy_state(k TEXT PRIMARY KEY, v TEXT NOT NULL) STRICT;`;
