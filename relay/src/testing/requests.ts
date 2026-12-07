/** Test builders for relay requests (test-only: lives under testing/). */
let turnCounter = 0;

/** A fresh, valid UUIDv7 per call so admission dedupe never collides across tests. */
export function uuid7(): string {
  turnCounter += 1;
  const tail = turnCounter.toString(16).padStart(12, '0');
  return `019aef3c-7a10-7cc2-9a3e-${tail}`;
}

export const SESSION = '019aef3c-7a10-7cc2-8a3e-000000000001';

export function turnBody(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    route: 'dev.local',
    personaVersion: '0.2.0',
    sessionId: SESSION,
    sessionStartedAt: 1_765_000_000_000,
    messages: [{ role: 'user', parts: [{ type: 'text', text: 'Good evening, Hollis.' }] }],
    clientTurnId: uuid7(),
    step: 1,
    recipients: [],
    ...over,
  };
}
