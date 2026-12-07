/**
 * What the Pane says when a turn can't finish (SPEC-025 §6.7; SG-ERR-001/004/032). The catalogue ID comes
 * from core's single decision (`copyForTurnState`, `resolveCatalogueId`); the words come from the i18n
 * catalogue, so no code, status or provider name is ever shown. Every non-silent entry here is a degraded
 * surface, so it carries the SG-CRS-008 line (`crisisLine: true`) unless it is CHAT-07, whose own body is the
 * screen's crisis line. @complexity time O(1)
 */
import { EpochMs, type TurnState } from '@slowglass/contracts';
import { catalogueKeys, copyForTurnState, type CatalogueId, type StorageError } from '@slowglass/core';
import { isCopyKey, t, type CopyVars } from '../../../shared/i18n/index';
import type { DrainOutcome } from './drain';

export interface PaneNotice {
  readonly id: CatalogueId;
  readonly title: string | null;
  readonly body: string;
  readonly flavour: string | null;
  /** Show the SG-CRS-008 line with this notice. */
  readonly crisisLine: boolean;
  readonly ref: string | null;
  readonly canRetry: boolean;
}

function read(key: string, vars: CopyVars): string | null {
  return isCopyKey(key) ? t(key, vars) : null;
}

export function noticeFor(id: CatalogueId, vars: CopyVars, extra?: { readonly ref?: string }): PaneNotice {
  const k = catalogueKeys(id);
  const body = read(k.body, vars) ?? read(k.fallback, vars) ?? t('errors.UNK-03.body');
  return {
    id,
    title: read(k.title, vars),
    body,
    flavour: read(k.flavour, vars),
    crisisLine: id !== 'CHAT-07',
    ref: extra?.ref ?? null,
    canRetry: id === 'CHAT-05',
  };
}

const STATE_CTX = { pausedByDailyLimit: false, lettersModeFromConsent: false, probation: false } as const;

function storageId(e: StorageError): CatalogueId {
  return e.code === 'DiskFull' ? 'STO-01' : 'UNK-03';
}

function stateFor(o: DrainOutcome): TurnState | null {
  if (o.kind === 'waiting') return { s: 'waiting-for-network', why: o.why, since: EpochMs.parse(0) };
  if (o.kind === 'held') return { s: 'held', why: o.why };
  return null;
}

/** The notice for a drain outcome; null when nothing needs saying. */
export function noticeForOutcome(
  o: DrainOutcome,
  c: { readonly safety: boolean; readonly name: string },
): PaneNotice | null {
  const vars = { name: c.name };
  if (o.kind === 'storage') return noticeFor(storageId(o.error), vars);
  if (o.kind === 'failed') return noticeFor('CHAT-05', vars, { ref: o.ref });
  const state = stateFor(o);
  if (state === null) return null;
  const id = copyForTurnState(state, { ...STATE_CTX, safetyLetter: c.safety });
  return id === 'NONE' ? null : noticeFor(id, vars);
}
