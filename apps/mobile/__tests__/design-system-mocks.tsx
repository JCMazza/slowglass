/**
 * Import FIRST in any test that renders design-system primitives: Skia is a native renderer, so the design
 * system's own Jest setup swaps it for host views (icons are checked by props; pixels on the emulator).
 * Reusing that file keeps the mock resolved from the design system's own Skia dependency.
 */
import '../../../packages/design-system/src/testing/jest-setup';
