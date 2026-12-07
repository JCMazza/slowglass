/**
 * Local mirror of the `Result` shape in packages/core/src/result.ts (STANDARDS §4.1). `evals/` is not a
 * pnpm workspace yet (pnpm-workspace.yaml is frozen), so it cannot import `@slowglass/core`. When O adds
 * the workspace entry, delete this file and import from `@slowglass/core` (SPEC-029 §6.1).
 */
export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E> = { readonly ok: false; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });

/**
 * Boundary helper for synchronous throwers (here: `new RegExp` over case data). The harness's only
 * try/catch, mirroring `fromThrowable` in packages/core/src/result.ts.
 */
export function fromThrowable<T, E>(run: () => T, onThrow: (cause: unknown) => E): Result<T, E> {
  // eslint-disable-next-line no-restricted-syntax -- the harness's one sanctioned try/catch (core mirror)
  try {
    return ok(run());
  } catch (cause) {
    return err(onThrow(cause));
  }
}

/** Harness error taxonomy: the subset of the shared taxonomy the harness can return (SPEC-029 §11). */
export type HarnessError =
  | {
      readonly kind: 'validation';
      readonly code: 'SchemaMismatch' | 'Malformed';
      readonly where: string;
      readonly paths: readonly string[];
    }
  | {
      readonly kind: 'validation';
      readonly code: 'SelfTestFailed';
      readonly where: string;
      readonly paths: readonly string[];
    }
  | {
      readonly kind: 'network';
      readonly code: 'Unreachable' | 'BadStatus' | 'BadStream';
      readonly where: string;
    }
  | { readonly kind: 'domain'; readonly code: 'CostGuardTripped' | 'Degraded'; readonly where: string };

export const validationError = (where: string, paths: readonly string[]): HarnessError => ({
  kind: 'validation',
  code: 'SchemaMismatch',
  where,
  paths,
});
