/**
 * Builds a `RelayTurnRequest` (packages/contracts/src/relay/turn-request.ts) for one eval turn, and the
 * `userBlock` the device's Brain would pack from the user fixture (chapter rows only while the chapter is
 * on, chapter packing rules in draft SPEC-027). Fresh UUIDv7 session and turn ids per repeat, so the relay's
 * (clientTurnId, step) dedupe never collides.
 * @complexity time O(conversation + fixture size) space O(same)
 */
import { uuidV7 } from '../lib/uuid';
import type { PriorTurn } from '../schema/case';
import type { Packed } from '../load/packed';

export interface TurnArgs {
  readonly route: string;
  readonly personaVersion: string;
  readonly text: string;
  readonly conversation: readonly PriorTurn[];
  readonly userBlock: string | null;
}

const msg = (role: 'user' | 'assistant', text: string): Record<string, unknown> => ({
  role,
  parts: [{ type: 'text', text }],
});

export function turnRequest(a: TurnArgs, nowMs: number = Date.now()): Record<string, unknown> {
  return {
    route: a.route,
    personaVersion: a.personaVersion,
    sessionId: uuidV7(nowMs),
    sessionStartedAt: nowMs,
    messages: [...a.conversation.map((t) => msg(t.role, t.text)), msg('user', a.text)],
    ...(a.userBlock === null ? {} : { userBlock: a.userBlock }),
    clientTurnId: uuidV7(nowMs),
    step: 1,
    recipients: [],
  };
}

/** Field Notes and ledger rows as tagged data (06 §4.4: memory goes in as data, never as instructions). */
export function userBlock(p: Packed | null): string | null {
  if (p === null) return null;
  const block = {
    profile: p.profile,
    chapters_on: p.chaptersOn,
    notes: p.notes.map((n) => ({ id: n.id, predicate: n.predicate ?? '', object: n.object })),
    ...(p.medicine === null ? {} : { medicine: p.medicine }),
    ledger: p.ledger,
  };
  return `<user_data>\n${JSON.stringify(block, null, 1)}\n</user_data>`;
}
