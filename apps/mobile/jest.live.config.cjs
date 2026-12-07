// Live checks (`pnpm --filter @slowglass/mobile test:live`): tests that start a real local process, such as
// the relay under `wrangler dev` in fixture mode. Not part of `pnpm verify` or CI: they need a free port and
// take a while to start. Free and local only: no model, no key, no paid call.
const base = require('./jest.config.js');

/** @type {import('jest').Config} */
module.exports = {
  ...base,
  testMatch: ['**/*.live.test.ts'],
  testPathIgnorePatterns: ['/node_modules/'],
  testTimeout: 60_000,
  maxWorkers: 1,
};
