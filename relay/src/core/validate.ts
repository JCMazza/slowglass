/**
 * Entry validation for POST /v1/turn (O-owned; 06 §5.1, STANDARDS §6). Parse before anything else:
 * - zod RelayTurnRequest (strict: unknown keys rejected; roles other than user/assistant rejected);
 * - route allowlist: a known route, never an `internal` one, `devOnly` routes only outside prod mode;
 * - the per-route body cap (256 KB text routes, 4 MB image routes; the read itself is capped at the max).
 */
import {
  RelayTurnRequest,
  ROUTES,
  routeName,
  type ChainMode,
  type RelayTurnRequest as TurnRequest,
  type RouteName,
  type RouteSpec,
} from '@slowglass/contracts';
import { err, ok, parseJsonAt, type Result, type ValidationError } from '@slowglass/core';

/** The largest per-route cap; bodies are never buffered beyond it. */
export const MAX_BODY_BYTES = Math.max(...Object.values(ROUTES).map((r) => r.bodyCapKb)) * 1024;

export interface ValidTurn {
  readonly req: TurnRequest;
  readonly route: RouteName;
}

const rejected = (
  paths: readonly string[],
  code: ValidationError['code'] = 'SchemaMismatch',
): Result<never, ValidationError> => err({ kind: 'validation', code, boundary: 'worker-request', paths });

/** @complexity time O(body) space O(body) */
export function validateTurn(
  body: string,
  bodyBytes: number,
  mode: ChainMode,
): Result<ValidTurn, ValidationError> {
  const parsed = parseJsonAt(RelayTurnRequest, body, 'worker-request');
  if (!parsed.ok) return parsed;
  const route = routeName(parsed.value.route);
  if (route === undefined) return rejected(['route']);
  const spec: RouteSpec = ROUTES[route];
  if (spec.internal === true) return rejected(['route']);
  if (spec.devOnly === true && mode === 'prod') return rejected(['route']);
  if (bodyBytes > spec.bodyCapKb * 1024) return rejected(['body'], 'OutOfRange');
  return ok({ req: parsed.value, route });
}
