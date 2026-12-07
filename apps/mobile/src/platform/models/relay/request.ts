/**
 * ModelRequest → RelayTurnRequest (06 §5.1) plus the per-turn step/lease ledger that makes turns resumable:
 * - the same `clientTurnId` (UUIDv7, from `meta.turnId`) is sent on every attempt, so the relay dedupes on
 *   (turnId, step) (SG-RELAY-016);
 * - a retry that never saw `meta` resends the same step; once `meta` arrived, the next call (tool step or a
 *   continuation after StreamDropped) is step + 1 with the lease from that `meta` (SG-RELAY-018) — the
 *   continuation rule: continue on the next step, never replace the shown text;
 * - the latest signed receipt rides on the next request as `prevReceipt`;
 * - when the relay answers `DuplicateTurn` or `LeaseExpired`, the turn restarts ONCE at step 1 under a
 *   fresh wire id (SG-RELAY-034); the caller keeps its own turn id, and a continuation signed under the
 *   old wire id is carried over with `restartOf`.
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
  /** The `clientTurnId` on the wire: the caller's turn id until a restart, then the fresh one. */
  readonly wireId: TurnId;
  readonly step: number;
  readonly lease?: string;
  /** The one restart this turn may make has been used (never loop). */
  readonly restarted: boolean;
  /** After a restart, until its first `meta`: the wire id whose stream signed the caller's continuation. */
  readonly restartOf?: TurnId;
}

/** Keyed by the caller's turn id. Data structure: a Map in insertion order, evicting the oldest entry. */
export class TurnLedger {
  private readonly steps = new Map<TurnId, StepState>();
  private receipt: string | null = null;

  /** @complexity time O(1) */
  next(turnId: TurnId): StepState {
    return this.steps.get(turnId) ?? { wireId: turnId, step: 1, restarted: false };
  }

  private put(turnId: TurnId, s: StepState): void {
    this.steps.delete(turnId);
    this.steps.set(turnId, s);
    if (this.steps.size > LEDGER_MAX) {
      const oldest = this.steps.keys().next();
      if (oldest.done !== true) this.steps.delete(oldest.value);
    }
  }

  /** `meta` carries the lease for the following step. @complexity time O(1) amortized */
  onMeta(turnId: TurnId, f: Extract<SseFrame, { type: 'meta' }>): void {
    const { wireId, restarted } = this.next(turnId);
    this.put(turnId, { wireId, step: f.step + 1, lease: f.lease, restarted });
  }

  /**
   * Moves the turn to step 1 under a fresh id (drawn only when the restart happens). False when this turn
   * has already restarted once: the caller then ends with the relay's typed error instead of trying again
   * (SG-RELAY-035).
   * @complexity time O(1) amortized
   */
  restart(turnId: TurnId, fresh: () => TurnId): boolean {
    const cur = this.next(turnId);
    if (cur.restarted) return false;
    this.put(turnId, { wireId: fresh(), step: 1, restarted: true, restartOf: cur.wireId });
    return true;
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
  { readonly ok: true; readonly body: TurnRequest } | { readonly ok: false; readonly code: ProviderCode };

/** The optional envelope fields, present only when set (the contract uses exactOptional). */
function optionals(req: ModelRequest, state: StepState, receipt: string | null) {
  const userBlock = req.system.map((s) => s.text).join('\n\n');
  const { lease, restartOf } = state;
  // `restartOf` only travels with the continuation it explains (SG-RELAY-033).
  const carried = req.continuation === undefined || restartOf === undefined ? {} : { restartOf };
  return {
    ...(userBlock === '' ? {} : { userBlock }),
    ...(req.operatorNotes === undefined ? {} : { operatorNotes: req.operatorNotes }),
    ...(req.continuation === undefined ? {} : { continuation: req.continuation }),
    ...carried,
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
  const state = a.ledger.next(turnId.data);
  const parsed = RelayTurnRequest.safeParse({
    route: req.meta.route,
    personaVersion: a.cfg.personaVersion,
    sessionId: a.session.sessionId,
    sessionStartedAt: a.session.sessionStartedAt,
    messages: req.messages,
    clientTurnId: state.wireId,
    step: state.step,
    recipients: recipientsOf(ctx),
    ...optionals(req, state, a.ledger.prevReceipt),
  });
  return parsed.success ? { ok: true, body: parsed.data } : { ok: false, code: 'InvalidRequest' };
}
