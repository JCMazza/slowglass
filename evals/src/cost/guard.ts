/**
 * Cost guard (SG-GPF-107..109; PLAN A3 zero spend). Free means: the relay in `fixture` mode, or the relay
 * in `dev` mode on the local Ollama model, both on a loopback `wrangler dev`. Anything else is paid and
 * needs `--allow-paid`, which only the founder sets once he says "ready". The judge is always local.
 * @complexity time O(1) space O(1)
 */
import { err, ok, type HarnessError, type Result } from '../lib/result';

export const MODES = ['fixture', 'ollama', 'paid'] as const;
export type Mode = (typeof MODES)[number];

/** The relay's fixture models (relay/config/chains.ts: fixture-mode chains fall back between the two). */
const FIXTURE_KEYS = ['fixture', 'fixture-alt'] as const;

/** Model keys that cost nothing (relay/config/models.ts: the fixture models and `ollama-local`). */
export const FREE_MODEL_KEYS: ReadonlySet<string> = new Set([...FIXTURE_KEYS, 'ollama-local']);

/** Model keys the relay should serve in each free mode; anything else means the run is degraded. */
export const EXPECTED_MODELS: Readonly<Record<Exclude<Mode, 'paid'>, ReadonlySet<string>>> = {
  fixture: new Set(FIXTURE_KEYS),
  ollama: new Set(['ollama-local']),
};

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function isLoopback(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const u = new URL(url);
  const local = LOOPBACK.has(u.hostname) || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/u.test(u.hostname);
  return local && (u.protocol === 'http:' || u.protocol === 'https:');
}

export interface Preflight {
  readonly mode: Mode;
  readonly relayUrl: string;
  readonly judgeUrl: string | null;
  readonly allowPaid: boolean;
}

const tripped = (where: string): HarnessError => ({ kind: 'domain', code: 'CostGuardTripped', where });

/** Runs before any request (SG-GPF-107, SG-GPF-109). */
export function preflight(p: Preflight): Result<undefined, HarnessError> {
  if (p.mode === 'paid' && !p.allowPaid) return err(tripped('mode paid needs --allow-paid'));
  if (!isLoopback(p.relayUrl) && !p.allowPaid) return err(tripped('relay url is not loopback'));
  if (p.judgeUrl !== null && !isLoopback(p.judgeUrl)) return err(tripped('judge url is not loopback'));
  return ok(undefined);
}

/** Runs on every `meta` frame (SG-GPF-108). */
export function checkServed(modelKey: string, allowPaid: boolean): Result<undefined, HarnessError> {
  return FREE_MODEL_KEYS.has(modelKey) || allowPaid ? ok(undefined) : err(tripped(`served by ${modelKey}`));
}
