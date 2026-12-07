/**
 * Builds the `ModelRequest` for a turn from the transcript (SPEC-030 SG-CHAT-002). Device-side only: no
 * system segments (the relay adds the persona), consecutive letters of the same role are merged in order (the
 * waiting letters of one conversation go as one turn), and a leading Hollis letter is dropped so the history
 * starts with the person. @complexity time O(n) space O(n) @bounds n ≤ 50 letters
 */
import { RouteId, type Message } from '@slowglass/contracts';
import type { ModelRequest, Sensitivity } from '@slowglass/core';
import type { Letter } from '../data/chat-store';

export const HISTORY_LETTERS = 50;
const MAX_OUTPUT_TOKENS = 1024;

const EVERYDAY = RouteId.parse('chat.everyday');
const SENSITIVE = RouteId.parse('chat.sensitive');

export function toMessages(letters: readonly Letter[]): Message[] {
  const out: { role: 'user' | 'assistant'; text: string }[] = [];
  for (const l of letters) {
    const last = out.at(-1);
    if (last?.role === l.role) last.text = `${last.text}\n\n${l.body}`;
    else if (out.length > 0 || l.role === 'user') out.push({ role: l.role, text: l.body });
  }
  return out.map((m) => ({ role: m.role, parts: [{ type: 'text', text: m.text }] }));
}

export function buildRequest(
  letters: readonly Letter[],
  turn: { readonly turnId: string; readonly safety: boolean },
): ModelRequest {
  const sensitivity: Sensitivity = turn.safety ? 'crisis' : 'user-content';
  return {
    system: [],
    messages: toMessages(letters),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    meta: { route: turn.safety ? SENSITIVE : EVERYDAY, sensitivity, turnId: turn.turnId, background: false },
  };
}
