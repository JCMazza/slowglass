/**
 * /v1/turn before the stream (owner W3; the gate is W5's): reading and checking the request, then the
 * admission gate with its refusals turned into the device's restart signals (SPEC-005, SPEC-006).
 */
import { ModelKey, ProviderId, type RelayTurnRequest, type RouteName } from '@slowglass/contracts';
import { err, type AppError, type Clock, type Result } from '@slowglass/core';
import {
  admitInstall,
  INSTALL_TOKEN_HEADER,
  readInstallToken,
  type AdmissionDeps,
  type ReadInstall,
  type StepGrant,
} from '../admission/index';
import type { RelayConfig } from '../core/env';
import { errorResponse, readTextCapped } from '../core/http';
import { MAX_BODY_BYTES, validateTurn } from '../core/validate';
import { isPersonaVersion } from '../persona/index';
import { verifyContinuation } from '../retry/index';

/** Steps per turn (tool loop) reserved by one admit. */
export const MAX_STEPS = 4;

/** A semantically invalid turn; `path` names the offending field (never its value). */
const invalid = (path: 'personaVersion' | 'continuation'): AppError => ({
  kind: 'validation',
  code: 'SchemaMismatch',
  boundary: 'worker-request',
  paths: [path],
});

/** A typed, content-free signal that this `(clientTurnId, step)` cannot go on (HTTP 409). */
const restartSignal = (code: 'DuplicateTurn' | 'LeaseExpired'): AppError => ({
  kind: 'provider',
  code,
  providerId: ProviderId.parse('relay'),
  modelKey: ModelKey.parse('relay'),
  afterFirstToken: false,
});

/**
 * The gate reports a replayed step and an expired or spent lease as validation errors; to the device they
 * are restart signals, not a broken request (SG-RELAY-031/032/040). A forged, misbound or wrong-step lease
 * stays a validation error, expired or not (SG-LIMIT-027). @complexity time O(1)
 */
function resumeSignal(e: AppError): AppError {
  if (e.kind !== 'validation' || e.boundary !== 'worker-request') return e;
  if (e.paths[0] === 'clientTurnId') return restartSignal('DuplicateTurn');
  if (e.paths[0] === 'lease' && e.paths[1] === 'exp') return restartSignal('LeaseExpired');
  return e;
}

/** For an install whose token is read: admission (step 1) or the install-bound lease check (step n). W5 gate. */
export async function stepGate(
  deps: AdmissionDeps & { readonly clock: Clock },
  req: RelayTurnRequest,
  x: { readonly l0: boolean; readonly install: ReadInstall; readonly estMicros: number },
): Promise<Result<StepGrant, AppError>> {
  const input = {
    turnId: req.clientTurnId,
    sessionId: req.sessionId,
    step: req.step,
    lease: req.lease,
    crisisEvidence: x.l0,
    maxSteps: MAX_STEPS,
    estMicros: x.estMicros,
    restartOf: req.restartOf, // the turn this one restarts: admitted once on it (SG-LIMIT-041)
    nowMs: deps.clock.now(),
  };
  const r = await admitInstall(deps, input, x.install);
  return r.ok ? r : err(resumeSignal(r.error));
}

export interface ReadTurn {
  readonly req: RelayTurnRequest;
  readonly route: RouteName;
  readonly install: ReadInstall;
  /** The continuation's signature verified as escalated (SG-RELAY-041). */
  readonly signed: boolean;
  /** Size of the request body, for cost estimates. */
  readonly inputChars: number;
}

/** Token, capped body, entry validation, persona and continuation signature; a refusal as its Response. */
export async function readTurn(
  request: Request,
  deps: { readonly cfg: RelayConfig; readonly clock: Clock },
): Promise<ReadTurn | Response> {
  // The token is read from the header alone, so a caller who cannot prove an install gets its 401 before
  // the relay reads, parses or scans up to MAX_BODY_BYTES for it (SG-LIMIT-026). Expiry is decided later.
  const header = request.headers.get(INSTALL_TOKEN_HEADER);
  const install = await readInstallToken(deps.cfg, header, deps.clock.now());
  if (!install.ok) return errorResponse(install.error);
  const body = await readTextCapped(request, MAX_BODY_BYTES);
  if (!body.ok) return errorResponse(body.error);
  const v = validateTurn(body.value, new TextEncoder().encode(body.value).byteLength, deps.cfg.mode);
  if (!v.ok) return errorResponse(v.error);
  const { req, route } = v.value;
  if (!isPersonaVersion(req.personaVersion)) return errorResponse(invalid('personaVersion'));
  const inputChars = body.value.length;
  if (req.continuation === undefined)
    return { req, route, install: install.value, signed: false, inputChars };
  // A continuation is signed for the turn that streamed it; a restarted turn names that turn (SG-RELAY-033).
  // The signature also binds whether that turn was escalated (SG-RELAY-041).
  const cont = await verifyContinuation(
    deps.cfg.hmacKey,
    req.restartOf ?? req.clientTurnId,
    req.continuation,
  );
  if (!cont.valid) return errorResponse(invalid('continuation'));
  return { req, route, install: install.value, signed: cont.escalated, inputChars };
}
