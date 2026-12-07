import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import * as z from 'zod';
import { parseAt, parseJsonAt } from './validate';

const Schema = z.strictObject({ name: z.string(), age: z.int().min(0) });

describe('trust-boundary parsing', () => {
  test.prop([fc.string({ minLength: 8 })])('validation errors carry paths only, never values', (secret) => {
    const r = parseAt(Schema, { name: 7, age: secret }, 'http');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toMatchObject({ kind: 'validation', code: 'SchemaMismatch', boundary: 'http' });
      expect(JSON.stringify(r.error)).not.toContain(secret);
      expect([...r.error.paths].sort()).toEqual(['age', 'name']);
    }
  });

  test.prop([fc.string()])('parseJsonAt never throws and maps bad JSON to Malformed', (text) => {
    const r = parseJsonAt(Schema, text, 'sse');
    if (!r.ok) expect(['Malformed', 'SchemaMismatch']).toContain(r.error.code);
  });

  test('parseJsonAt parses valid input', () => {
    expect(parseJsonAt(Schema, '{"name":"Hollis","age":120}', 'kv')).toEqual({
      ok: true,
      value: { name: 'Hollis', age: 120 },
    });
    expect(parseJsonAt(Schema, '{"name":', 'kv')).toEqual({
      ok: false,
      error: { kind: 'validation', code: 'Malformed', boundary: 'kv', paths: [] },
    });
  });
});
