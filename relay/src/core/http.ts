/**
 * HTTP helpers (O-owned). Error bodies are `{kind, code}` only (plus paths for validation, which carry
 * field names, never values; STANDARDS §8.1 R3). Bodies are read with a hard byte cap before parsing.
 */
import { err, ok, type AppError, type Result, type ValidationError } from '@slowglass/core';

export type ErrorBody = { readonly kind: string; readonly code: string; readonly paths?: readonly string[] };

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

/** Maps a taxonomy error to its HTTP status and content-free body. @complexity time O(1) */
export function errorResponse(e: AppError): Response {
  if (e.kind === 'cancelled') return json({ kind: 'cancelled', code: e.reason }, 499);
  const body: ErrorBody =
    e.kind === 'validation' ? { kind: e.kind, code: e.code, paths: e.paths } : { kind: e.kind, code: e.code };
  return json(body, statusFor(e));
}

function statusFor(e: Exclude<AppError, { kind: 'cancelled' }>): number {
  switch (e.kind) {
    case 'validation':
      return e.code === 'OutOfRange' && e.paths.includes('body') ? 413 : 400;
    case 'provider':
      // 409: this (turnId, step) cannot go on; the device restarts the turn once (SPEC-005 SG-RELAY-031/032).
      if (e.code === 'DuplicateTurn' || e.code === 'LeaseExpired') return 409;
      return e.code === 'InvalidRequest' ? 400 : 503;
    case 'consent':
      return 403;
    case 'domain':
    case 'safety':
      return 409;
    case 'network':
      // The install token did not prove the caller (SPEC-006 SG-LIMIT-017/018); the device keys on the code.
      return e.code === 'AttestationFailed' || e.code === 'TokenExpired' ? 401 : 503;
    case 'storage':
    case 'platform':
      return 503;
    default:
      return 500;
  }
}

const tooLarge: ValidationError = {
  kind: 'validation',
  code: 'OutOfRange',
  boundary: 'http',
  paths: ['body'],
};

/** Reads a body stream up to `capBytes`; null (and the stream cancelled) once over the cap. */
async function drainCapped(
  reader: ReadableStreamDefaultReader,
  capBytes: number,
): Promise<Uint8Array[] | null> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done) return chunks;
    const chunk: unknown = r.value;
    if (chunk instanceof Uint8Array) {
      total += chunk.byteLength;
      chunks.push(chunk);
    }
    if (total > capBytes) {
      await reader.cancel();
      return null;
    }
  }
}

/**
 * Reads the body as UTF-8 text, refusing anything over `capBytes` without buffering past the cap.
 * @complexity time O(min(body, cap)) space O(cap)
 */
export async function readTextCapped(
  req: Request,
  capBytes: number,
): Promise<Result<string, ValidationError>> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > capBytes) return err(tooLarge);
  if (req.body === null) return ok('');
  const chunks = await drainCapped(req.body.getReader(), capBytes);
  if (chunks === null) return err(tooLarge);
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return ok(new TextDecoder().decode(all));
}
