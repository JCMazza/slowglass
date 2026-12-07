// Jest for the design system (STANDARDS §16; SPEC-029): jest-expo preset + RNTL, mirroring apps/mobile.
// Skia is replaced by a light host-component mock in src/testing/jest-setup.ts (icons are checked by their
// props; pixels are checked on the emulator).
const TRANSFORM = [
  '[.]pnpm',
  '(jest-)?react-native',
  '@react-native(-community)?',
  'expo(nent)?',
  '@expo(nent)?/.*',
  'expo-.*',
  '@shopify/.*',
];

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.test.ts?(x)'],
  setupFilesAfterEnv: ['<rootDir>/src/testing/jest-setup.ts'],
  transformIgnorePatterns: [`node_modules/(?!(${TRANSFORM.join('|')})/)`],
};
