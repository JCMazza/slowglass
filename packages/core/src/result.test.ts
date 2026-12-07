import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import {
  all,
  andThen,
  err,
  fromPromise,
  fromThrowable,
  map,
  mapErr,
  ok,
  unwrapOr,
  type Result,
} from './result';

const resultArb: fc.Arbitrary<Result<number, string>> = fc.oneof(
  fc.integer().map((v) => ok(v)),
  fc.string().map((e) => err(e)),
);
const fnArb = fc.func(fc.integer());
const toResult = fc.func(resultArb);

describe('Result', () => {
  test.prop([resultArb])('SG-CORE-001 SPEC-001/P1 map(identity) is identity (functor law)', (r) => {
    expect(map(r, (x) => x)).toEqual(r);
  });

  test.prop([resultArb, fnArb, fnArb])('SG-CORE-001 SPEC-001/P1 map composes (functor law)', (r, f, g) => {
    expect(map(map(r, f), g)).toEqual(map(r, (x) => g(f(x))));
  });

  test.prop([fc.integer(), toResult])('SG-CORE-001 SPEC-001/P1 andThen left identity (monad law)', (v, f) => {
    expect(andThen(ok(v), f)).toEqual(f(v));
  });

  test.prop([resultArb])('SG-CORE-001 SPEC-001/P1 andThen right identity (monad law)', (r) => {
    expect(andThen(r, (x) => ok(x))).toEqual(r);
  });

  test.prop([resultArb, toResult, toResult])(
    'SG-CORE-001 SPEC-001/P1 andThen is associative (monad law)',
    (r, f, g) => {
      expect(andThen(andThen(r, f), g)).toEqual(andThen(r, (x) => andThen(f(x), g)));
    },
  );

  test.prop([resultArb, fc.func(fc.string())])('mapErr leaves Ok untouched', (r, f) => {
    const out = mapErr(r, f);
    if (r.ok) expect(out).toEqual(r);
    else expect(out).toEqual(err(f(r.error)));
  });

  test.prop([resultArb, fc.integer()])('unwrapOr returns the value or the fallback', (r, fb) => {
    expect(unwrapOr(r, fb)).toBe(r.ok ? r.value : fb);
  });

  test.prop([fc.array(resultArb)])('all returns the first Err, else every value in order', (rs) => {
    const firstErr = rs.find((r) => !r.ok);
    const out = all(rs);
    if (firstErr) expect(out).toBe(firstErr);
    else expect(out).toEqual(ok(rs.map((r) => (r.ok ? r.value : 0))));
  });

  test('SG-CORE-001 fromThrowable maps throws to Err without rethrowing', () => {
    const r = fromThrowable(
      () => {
        throw new Error('secret text');
      },
      () => 'mapped',
    );
    expect(r).toEqual(err('mapped'));
    expect(
      fromThrowable(
        () => 3,
        () => 'x',
      ),
    ).toEqual(ok(3));
  });

  test('SG-CORE-001 fromPromise maps rejections to Err', async () => {
    await expect(
      fromPromise(
        () => Promise.reject(new Error('boom')),
        () => 'mapped',
      ),
    ).resolves.toEqual(err('mapped'));
    await expect(
      fromPromise(
        () => Promise.resolve(2),
        () => 'x',
      ),
    ).resolves.toEqual(ok(2));
  });
});
