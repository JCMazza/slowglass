/**
 * Worker env parsing (O-owned; STANDARDS §6 boundary 'env'). The LLM_MODE production guard lives here:
 * a production Worker refuses `dev` and `fixture` modes and refuses to run without the HMAC secret.
 * The dev HMAC key is a public, non-secret default and is used ONLY when ENVIRONMENT is 'dev': `test` and
 * `production` must supply RELAY_HMAC_KEY, and no environment but `dev` may be configured with the public key.
 * ENVIRONMENT has no default: a Worker deployed without it fails closed instead of running as dev.
 */
import * as z from 'zod';
import type { ChainMode } from '@slowglass/contracts';
import { err, ok, parseAt, type Result, type ValidationError } from '@slowglass/core';
import type { InstallDO } from '../do/install';
import type { SpendDO } from '../do/spend';

/** Bindings declared in wrangler.jsonc plus secrets the founder sets with `wrangler secret put`. */
export interface Env {
  readonly ENVIRONMENT?: string;
  readonly LLM_MODE?: string;
  readonly OLLAMA_BASE_URL?: string;
  /** Secret (production). Never logged, never in a URL. */
  readonly RELAY_HMAC_KEY?: string;
  /** Secret. Only read when an Anthropic route is enabled (founder "ready"). */
  readonly ANTHROPIC_API_KEY?: string;
  readonly INSTALL: DurableObjectNamespace<InstallDO>;
  readonly HOUSEHOLD: DurableObjectNamespace;
  readonly SPEND: DurableObjectNamespace<SpendDO>;
  readonly REPORT: DurableObjectNamespace;
  readonly TALLY: DurableObjectNamespace;
  /** Workers Rate Limiting bindings: a best-effort pre-filter on two routes only (06 §5.3). Optional. */
  readonly RL_REGISTER?: RateLimit;
  readonly RL_CHALLENGE?: RateLimit;
}

/** Public dev-only key (not a secret): lets `wrangler dev` mint tokens and leases with zero setup. */
export const DEV_HMAC_KEY = 'slowglass-dev-only-hmac-key-public-not-a-secret';

const EnvVars = z.object({
  ENVIRONMENT: z.enum(['dev', 'test', 'production']),
  LLM_MODE: z.enum(['prod', 'dev', 'fixture']).default('dev'),
  OLLAMA_BASE_URL: z.string().default(''),
  RELAY_HMAC_KEY: z.string().min(32).optional(),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
});

export interface RelayConfig {
  readonly environment: 'dev' | 'test' | 'production';
  readonly mode: ChainMode;
  readonly hmacKey: string;
  readonly ollamaBaseUrl: string;
  readonly anthropicKey: string | null;
}

/**
 * Parses and guards the env. Production with LLM_MODE dev/fixture, and `test` or production without the
 * HMAC secret (or with the public dev key), is a config error (fail closed), never a silent downgrade.
 * @complexity time O(1) space O(1)
 */
export function parseEnv(env: Env): Result<RelayConfig, ValidationError> {
  const r = parseAt(EnvVars, env, 'env');
  if (!r.ok) return r;
  const v = r.value;
  const isProd = v.ENVIRONMENT === 'production';
  if (isProd && v.LLM_MODE !== 'prod') return guardFailed('LLM_MODE');
  const hmacKey = resolveHmacKey(v.ENVIRONMENT, v.RELAY_HMAC_KEY);
  if (hmacKey === null) return guardFailed('RELAY_HMAC_KEY');
  return ok({
    environment: v.ENVIRONMENT,
    mode: v.LLM_MODE,
    hmacKey,
    ollamaBaseUrl: isProd ? '' : v.OLLAMA_BASE_URL,
    anthropicKey: v.ANTHROPIC_API_KEY ?? null,
  });
}

/**
 * The relay key, or null when the env must fail closed (SPEC-006 SG-LIMIT-020): dev falls back to the
 * public dev key; `test` and `production` need their own key, and it may not be the public one.
 */
function resolveHmacKey(environment: RelayConfig['environment'], key: string | undefined): string | null {
  if (environment === 'dev') return key ?? DEV_HMAC_KEY;
  return key === undefined || key === DEV_HMAC_KEY ? null : key;
}

const guardFailed = (path: string): Result<never, ValidationError> =>
  err({ kind: 'validation', code: 'OutOfRange', boundary: 'env', paths: [path] });
