/**
 * Sessions escalated to `chat.sensitive` in this isolate (owner W3; 06 §4.5 "sticky and escalate-only per
 * session"; SPEC-004 SG-MODEL-041). The relay keeps no session state, so this is best effort: it holds
 * only `(install id, session id)` pairs and a timestamp, never content, and an evicted or other-isolate
 * session falls back to the durable signals (the install's 72 h `crisisUntil`, the lease's crisis flag
 * and the escalation-bound continuation signature, SG-RELAY-041).
 * Data structure: a `Map` in insertion order used as a bounded FIFO with a TTL checked on read and on add
 * (an expired entry is replaced, so a session that escalates again after the TTL is sticky again).
 * @complexity has/add O(1) amortized; space O(capacity) keys of ≤ 110 chars (≤ ~0.5 MB at 4,096)
 */

export const SESSION_BOOK_CAPACITY = 4_096;
/** Longer than any session the app keeps open; a stale entry only keeps a session on the safer route. */
export const SESSION_BOOK_TTL_MS = 12 * 60 * 60 * 1000;

export interface SessionEscalations {
  has(iid: string, sessionId: string, nowMs: number): boolean;
  add(iid: string, sessionId: string, nowMs: number): void;
}

export function createSessionEscalations(
  capacity: number = SESSION_BOOK_CAPACITY,
  ttlMs: number = SESSION_BOOK_TTL_MS,
): SessionEscalations {
  const at = new Map<string, number>();
  const key = (iid: string, sessionId: string): string => `${iid}:${sessionId}`;
  return {
    has(iid, sessionId, nowMs) {
      const t = at.get(key(iid, sessionId));
      return t !== undefined && nowMs - t <= ttlMs;
    },
    add(iid, sessionId, nowMs) {
      const k = key(iid, sessionId);
      const t = at.get(k);
      // Escalate-only: while an entry is live the first time stands, re-adding never extends or reorders.
      if (t !== undefined && nowMs - t <= ttlMs) return;
      // An expired entry is absent: a fresh escalation is recorded again, at the FIFO tail.
      if (t !== undefined) at.delete(k);
      if (at.size >= capacity) {
        const oldest = at.keys().next();
        if (oldest.done !== true) at.delete(oldest.value);
      }
      at.set(k, nowMs);
    },
  };
}
