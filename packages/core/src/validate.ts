/**
 * Trust-boundary parsing (STANDARDS §6). Boundary file: the one sanctioned JSON.parse lives here.
 * `jitless` keeps dev (V8), Workers (no `new Function`) and Hermes on the same code path.
 */
import * as z from 'zod';
import { err, fromThrowable, ok, type Result } from './result';
import type { Boundary, ValidationError } from './errors/taxonomy';

z.config({ jitless: true });

/** Parse untrusted input. Errors carry field paths only, never values (STANDARDS §8.1 R3). */
export function parseAt<S extends z.ZodType>(
  schema: S,
  input: unknown,
  boundary: Boundary,
): Result<z.output<S>, ValidationError> {
  const r = schema.safeParse(input);
  return r.success
    ? ok(r.data)
    : err({
        kind: 'validation',
        code: 'SchemaMismatch',
        boundary,
        paths: r.error.issues.map((i) => i.path.map(String).join('.')),
      });
}

export function parseJsonAt<S extends z.ZodType>(
  schema: S,
  text: string,
  boundary: Boundary,
): Result<z.output<S>, ValidationError> {
  const j = fromThrowable(
    // eslint-disable-next-line no-restricted-syntax -- the one sanctioned JSON.parse
    (): unknown => JSON.parse(text),
    (): ValidationError => ({ kind: 'validation', code: 'Malformed', boundary, paths: [] }),
  );
  return j.ok ? parseAt(schema, j.value, boundary) : j;
}
