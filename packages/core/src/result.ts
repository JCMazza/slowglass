/**
 * The only Result implementation in the repo (STANDARDS §4.1). Hand-rolled, zero dependencies.
 * Boundary file: `fromPromise` and `fromThrowable` are the sanctioned ways to turn a throw into a value.
 */
export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E> = { readonly ok: false; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;
export type AsyncResult<T, E> = Promise<Result<T, E>>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });
export const OK_VOID: Ok<undefined> = Object.freeze({ ok: true, value: undefined });

export const isOk = <T, E>(r: Result<T, E>): r is Ok<T> => r.ok;
export const isErr = <T, E>(r: Result<T, E>): r is Err<E> => !r.ok;

export const map = <T, U, E>(r: Result<T, E>, f: (t: T) => U): Result<U, E> => (r.ok ? ok(f(r.value)) : r);
export const mapErr = <T, E, F>(r: Result<T, E>, f: (e: E) => F): Result<T, F> => (r.ok ? r : err(f(r.error)));
export const andThen = <T, U, E, F>(r: Result<T, E>, f: (t: T) => Result<U, F>): Result<U, E | F> =>
  r.ok ? f(r.value) : r;
export const unwrapOr = <T, E>(r: Result<T, E>, fallback: T): T => (r.ok ? r.value : fallback);

/** Boundary helper: the only sanctioned way to turn a rejecting promise into a Result. */
export async function fromPromise<T, E>(
  run: () => PromiseLike<T>,
  onReject: (cause: unknown) => E,
): AsyncResult<T, E> {
  try {
    return ok(await run());
  } catch (cause) {
    return err(onReject(cause));
  }
}

/** Boundary helper for synchronous throwers (JSON.parse, native module calls). */
export function fromThrowable<T, E>(run: () => T, onThrow: (cause: unknown) => E): Result<T, E> {
  try {
    return ok(run());
  } catch (cause) {
    return err(onThrow(cause));
  }
}

/**
 * First Err wins.
 * @complexity time O(n) space O(n)
 */
export function all<T, E>(rs: readonly Result<T, E>[]): Result<T[], E> {
  const out: T[] = [];
  for (const r of rs) {
    if (!r.ok) return r;
    // eslint-disable-next-line functional/immutable-data -- local accumulator, never escapes before return
    out.push(r.value);
  }
  return ok(out);
}
