// O-owned (06 §11.3). STANDARDS §9 layer 3: the workspace graph. SDK rules are generated from adapter.json
// files by scripts/gen-adapters.ts (tooling/generated/sdk-rules.json); never edit them here.
const { rules: sdkRules } = require('./tooling/generated/sdk-rules.json');

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const TESTS = '(\\.(test|bench)\\.tsx?$|/testing/|/__tests__/)';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'pure-packages-stay-pure',
      comment:
        'Pure packages run identically under Hermes, workerd and Node: npm deps limited to zod and fflate.',
      severity: 'error',
      from: {
        path: '^packages/(core|contracts|companion-brain|memory|backup-core|privacy)/src',
        pathNot: TESTS,
      },
      to: {
        dependencyTypes: ['npm', 'npm-dev', 'npm-peer', 'npm-optional', 'npm-no-pkg', 'npm-unknown'],
        pathNot: 'node_modules/(zod|fflate)/',
      },
    },
    {
      name: 'pure-packages-no-node-builtins',
      severity: 'error',
      from: {
        path: '^packages/(core|contracts|companion-brain|memory|backup-core|privacy)/src',
        pathNot: TESTS,
      },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'contracts-depend-on-nothing-local',
      comment: 'contracts → zod only (core → contracts, never the reverse).',
      severity: 'error',
      from: { path: '^packages/contracts/' },
      to: { path: '^(packages/(?!contracts/)|apps/|relay/)' },
    },
    {
      name: 'mobile-never-imports-relay',
      comment: 'Includes relay/src/persona: persona segments never ship in the app.',
      severity: 'error',
      from: { path: '^apps/mobile' },
      to: { path: '^relay/' },
    },
    {
      name: 'relay-never-imports-mobile',
      severity: 'error',
      from: { path: '^relay/' },
      to: { path: '^apps/' },
    },
    {
      name: 'storage-natives-only-in-storage',
      severity: 'error',
      from: { pathNot: '^(packages/storage|apps/mobile/src/platform/(sqlite|secure-store))/' },
      to: { path: 'node_modules/(expo-sqlite|@op-engineering/op-sqlite|expo-secure-store)/' },
    },
    {
      name: 'testing-only-from-tests',
      severity: 'error',
      from: { pathNot: TESTS },
      to: { path: '^packages/core/src/testing/' },
    },
    {
      name: 'adapters-do-not-import-adapters',
      severity: 'error',
      from: { path: '^(relay/src/adapters/llm|apps/mobile/src/platform/models)/([^/]+)/' },
      to: {
        path: '^(relay/src/adapters/llm|apps/mobile/src/platform/models)/',
        pathNot: '^$1/$2/|/_shared/',
      },
    },
    {
      name: 'not-to-test',
      severity: 'error',
      from: { pathNot: TESTS },
      to: { path: '\\.(test|bench)\\.tsx?$' },
    },
    // ---- GENERATED from adapter.json (scripts/gen-adapters.ts) ----
    ...sdkRules.map((r) => ({
      name: `sdk-only-in-adapter:${r.sdk}`,
      comment: `${r.sdk} may be imported only in ${r.allowedIn.join(', ')}.`,
      severity: 'error',
      from: { pathNot: `^(${r.allowedIn.map(esc).join('|')})/` },
      to: { path: `node_modules/${esc(r.sdk)}/` },
    })),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(node_modules|\\.turbo|coverage|dist)/|^tooling/lint-fixtures/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'react-native', 'default'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json'],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
