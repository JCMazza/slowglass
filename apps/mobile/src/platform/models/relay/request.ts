/**
 * ModelRequest → RelayTurnRequest (06 §5.1) plus the per-turn step/lease ledger that makes turns resumable:
 * - the same `clientTurnId` (UUIDv7, from `meta.turnId`) is sent on every attempt, so the relay dedupes on
 *   (turnId, step) (SG-RELAY-016);
 * - a retry that never saw `meta` resends the same step; once `meta` arrived, the next call (tool step or a
 *   continuation after StreamDropped) is step + 1 with the lease from that `meta` (SG-RELAY-018) — the
 *   continuation rule: continue on the next step, never replace the shown text;
 * - the latest signed receipt rides on the next request as `prevReceipt`.
 * The device never sends system text: only `session` segments (the per-user block) are sent, as `userBlock`.
 */
import {
  RecipientId,
  RelayTurnRequest,
  TurnId,
  type SseFrame,
  type RelayTurnRequest as TurnRequest,
} from '@slowglass/contracts';
import type { CallContext, ModelRequest, ProviderCode } from '@slowglass/core';
import type { RelayConfig, RelaySession } from './config';

/** Bounded: a turn's steps finish within minutes; older entries are evicted in insertion order. */
const LEDGER_MAX = 16;

interface StepState {
  readonly step: number;
  readonly lease?: string;
}

export class TurnLedger {
  private readonly steps = new Map<string, StepState>();
  private receipt: string | null = null;

  /** @complexity time O(1) */
  next(turnId: string): StepState {
    return this.steps.get(turnId) ?? { step: 1 };
  }

  /** `meta` carries the lease for the following step. @complexity time O(1) amortized */
  onMeta(f: Extract<SseFrame, { type: 'meta' }>): void {
    this.steps.delete(f.turnId);
    this.steps.set(f.turnId, { step: f.step + 1, lease: f.lease });
    if (this.steps.size > LEDGER_MAX) {
      const oldest = this.steps.keys().next();
      if (oldest.done !== true) this.steps.delete(oldest.value);
    }
  }

  onReceipt(receipt: string): void {
    this.receipt = receipt;
  }

  get prevReceipt(): string | null {
    return this.receipt;
  }
}

/** Recipients the user consented to, from the consent tokens' keys (`purpose:recipient`). Sorted, unique. */
function recipientsOf(ctx: CallContext): readonly RecipientId[] {
  const ids = new Set<string>();
  for (const t of ctx.consent) {
    const id = t.key.slice(t.key.indexOf(':') + 1);
    if (RecipientId.safeParse(id).success) ids.add(id);
  }
  return [...ids].sort().map((id) => RecipientId.parse(id));
}

export interface BuildArgs {
  readonly cfg: RelayConfig;
  readonly session: RelaySession;
  readonly ledger: TurnLedger;
}

export type Built =
  | { readonly ok: true; readonly turnId: TurnId; readonly body: TurnRequest }
  | { readonly ok: false; readonly code: ProviderCode };

/** The optional envelope fields, present only when set (the contract uses exactOptional). */
function optionals(req: ModelRequest, lease: string | undefined, receipt: string | null) {
  const userBlock = req.system.map((s) => s.text).join('\n\n');
  return {
    ...(userBlock === '' ? {} : { userBlock }),
    ...(req.operatorNotes === undefined ? {} : { operatorNotes: req.operatorNotes }),
    ...(req.continuation === undefined ? {} : { continuation: req.continuation }),
    ...(lease === undefined ? {} : { lease }),
    ...(receipt === null ? {} : { prevReceipt: receipt }),
  };
}

/** @complexity time O(request) space O(request) */
export function buildTurnRequest(req: ModelRequest, ctx: CallContext, a: BuildArgs): Built {
  const turnId = TurnId.safeParse(req.meta.turnId);
  if (!turnId.success || req.system.some((s) => s.stability !== 'session')) {
    return { ok: false, code: 'InvalidRequest' };
  }
  if ((req.tools?.length ?? 0) > 0) return { ok: false, code: 'CapabilityMissing' };
  const { step, lease } = a.ledger.next(turnId.data);
  const parsed = RelayTurnRequest.safeParse({
    route: req.meta.route,
    personaVersion: a.cfg.personaVersion,
    sessionId: a.session.sessionId,
    sessionStartedAt: a.session.sessionStartedAt,
    messages: req.messages,
    clientTurnId: turnId.data,
    step,
    recipients: recipientsOf(ctx),
    ...optionals(req, lease, a.ledger.prevReceipt),
  });
  return parsed.success
    ? { ok: true, turnId: turnId.data, body: parsed.data }
    : { ok: false, code: 'InvalidRequest' };
}
