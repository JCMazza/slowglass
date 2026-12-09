/**
 * three 0.187's CommonJS entry (which @react-three/fiber/native requires) calls `process.emitWarning` to flag
 * its own deprecation. React Native's `process` has no emitWarning, so loading three threw "undefined is not a
 * function" and took the home route down. This gives it a no-op before three loads. Import it first.
 */
const noop = () => undefined;
const proc: unknown = Reflect.get(globalThis, 'process');
if (typeof proc !== 'object' || proc === null) Reflect.set(globalThis, 'process', { emitWarning: noop });
else if (typeof Reflect.get(proc, 'emitWarning') !== 'function') Reflect.set(proc, 'emitWarning', noop);

export {};
