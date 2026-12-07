/**
 * The relay's last-resort error mapping (O-owned; STANDARDS §5). Used only by the single top-level
 * try/catch in src/index.ts. Never reads `.message` (V8 JSON.parse errors quote their input).
 */
import type { ErrorBody } from './http';

/** @complexity time O(1) space O(1) */
export function classifyThrown(e: unknown): ErrorBody {
  if (e instanceof SyntaxError) return { kind: 'provider', code: 'OutputInvalid' };
  if (e instanceof Error && e.name === 'AbortError') return { kind: 'cancelled', code: 'user' };
  return { kind: 'defect', code: 'Defect' };
}
