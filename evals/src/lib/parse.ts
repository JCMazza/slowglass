/**
 * Trust-boundary parsing for the harness. YAML 1.2 is a superset of JSON, so `parseDocument` handles both
 * case files and SSE `data:` lines without a throwing `JSON.parse` (STANDARDS §6: parse, then validate
 * with zod; errors carry paths, never values).
 * @complexity time O(bytes) space O(bytes)
 */
import { parseDocument } from 'yaml';
import type * as z from 'zod';
import { err, ok, validationError, type HarnessError, type Result } from './result';

export function parseText(text: string, where: string): Result<unknown, HarnessError> {
  const doc = parseDocument(text, { uniqueKeys: true, prettyErrors: false });
  if (doc.errors.length > 0) {
    return err({ kind: 'validation', code: 'Malformed', where, paths: doc.errors.map((e) => e.code) });
  }
  return ok(doc.toJS({ maxAliasCount: 100 }));
}

export function validate<S extends z.ZodType>(
  schema: S,
  input: unknown,
  where: string,
): Result<z.output<S>, HarnessError> {
  const r = schema.safeParse(input);
  return r.success
    ? ok(r.data)
    : err(
        validationError(
          where,
          r.error.issues.map((i) => i.path.map(String).join('.') || '(root)'),
        ),
      );
}

export function parseAndValidate<S extends z.ZodType>(
  schema: S,
  text: string,
  where: string,
): Result<z.output<S>, HarnessError> {
  const raw = parseText(text, where);
  return raw.ok ? validate(schema, raw.value, where) : raw;
}
