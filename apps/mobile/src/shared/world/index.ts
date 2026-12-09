/**
 * Hollis's 3D world (SPEC-036). Import this only where Hollis is on screen: it loads three.js and expo-gl.
 * `HollisWorld` is the native component; `kit` re-exports the framework-agnostic builders.
 */
export { HollisWorld, type HollisWorldProps } from './hollis-world';
export * from './kit';
