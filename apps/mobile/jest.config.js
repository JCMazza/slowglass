// Jest for the app (STANDARDS §16): jest-expo preset + React Native Testing Library.
// pnpm keeps packages under node_modules/.pnpm/<id>/node_modules/<name>/, so `.pnpm` itself must not be
// ignored; the allowlist below is then matched against the inner node_modules/<name>/ segment.
const TRANSFORM = [
  '[.]pnpm',
  '(jest-)?react-native',
  '@react-native(-community)?',
  'expo(nent)?',
  '@expo(nent)?/.*',
  'expo-.*',
  '@sentry/react-native',
  '@shopify/.*',
  'react-error-boundary',
  '@react-navigation/.*',
  'standard-navigation',
  // three's CommonJS build is a shim that require()s its ES module (dev 3D spike tests).
  'three',
];

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/src', '<rootDir>/plugins', '<rootDir>/__tests__'],
  testMatch: ['**/*.test.ts?(x)'],
  // `*.live.test.ts` start a real local process (the relay under wrangler dev); see jest.live.config.cjs.
  testPathIgnorePatterns: ['/node_modules/', '[.]live[.]test[.]ts$'],
  transformIgnorePatterns: [`node_modules/(?!(${TRANSFORM.join('|')})/)`],
};
