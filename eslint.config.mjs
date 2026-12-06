// O-owned (06 §11.3). STANDARDS §5 and §9.1 with the M0 fixes:
// - max-params off in src/hot/**; check-file applies to src/** only (expo-router files are excluded);
// - test and bench files are exempt from the purity rules; @slowglass/core/testing only from tests;
// - validated on the M0 fixture in tooling/lint-fixtures (pnpm lint:fixtures) before freezing.
// Vendor SDK import rules are generated from adapter.json files (tooling/generated/sdk-rules.json).
import { readFileSync } from 'node:fs';
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';
import checkFile from 'eslint-plugin-check-file';
import functional from 'eslint-plugin-functional';
import prettier from 'eslint-config-prettier';

const sdkRules = JSON.parse(
  readFileSync(new URL('./tooling/generated/sdk-rules.json', import.meta.url), 'utf8'),
).rules;

/** Every glob applies to the real tree and to its mirror in the lint fixture. */
const FIXTURE = 'tooling/lint-fixtures/';
const at = (...globs) => globs.flatMap((g) => [g, `${FIXTURE}${g}`]);

const TESTS = ['**/*.{test,bench}.{ts,tsx}', '**/testing/**', '**/__tests__/**'];
const BOUNDARY_FILES = at(
  '**/platform/**',
  'relay/src/adapters/**',
  'relay/src/index.ts',
  'packages/storage/**',
  '**/composition/**',
  'apps/mobile/app/**/_layout.tsx',
  'packages/core/src/{result,validate}.ts',
);
const PURE = at('packages/{core,contracts,companion-brain,backup-core}/src/**/*.ts');

const SYNTAX = {
  try: {
    selector: 'TryStatement',
    message: 'try/catch only in boundary files; use fromPromise/fromThrowable → Result.',
  },
  enum: { selector: 'TSEnumDeclaration', message: 'Use an `as const` object + literal union, or z.enum.' },
  jsonParse: {
    selector: "CallExpression[callee.object.name='JSON'][callee.property.name='parse']",
    message: 'Use parseJsonAt() (Result + zod).',
  },
};

const TESTING_IMPORT = {
  name: '@slowglass/core/testing',
  message: '@slowglass/core/testing is importable only from tests.',
};
/** no-restricted-imports options for a file that may use `allowedSdks` and (optionally) the testing kit. */
const restricted = (allowedSdks, allowTesting) => [
  'error',
  {
    paths: allowTesting ? [] : [TESTING_IMPORT],
    patterns: sdkRules
      .filter((r) => !allowedSdks.includes(r.sdk))
      .map((r) => ({
        group: [r.sdk, `${r.sdk}/**`],
        message: `${r.sdk} may be imported only in ${r.allowedIn.join(', ')} (generated from adapter.json).`,
      })),
  },
];
const sdkFolders = [...new Set(sdkRules.flatMap((r) => r.allowedIn))];
const sdksFor = (folder) => sdkRules.filter((r) => r.allowedIn.includes(folder)).map((r) => r.sdk);

export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/.turbo/**',
    '**/coverage/**',
    '**/.wrangler/**', // wrangler dev/deploy bundles and local state
    '**/dist/**',
    'docs/**',
    `${FIXTURE}**`, // linted on purpose by scripts/check-lint-fixtures.ts
  ]),
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  { files: ['**/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: {
      globals: { process: 'readonly', module: 'writable', require: 'readonly', URL: 'readonly' },
    },
  },

  // ---- Module boundaries inside apps/mobile (STANDARDS §9 layer 2) ----
  {
    files: at('apps/mobile/**/*.{ts,tsx}'),
    plugins: { boundaries },
    settings: {
      'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js', '.mjs'] } },
      'boundaries/elements': [
        { type: 'route', pattern: 'apps/mobile/app' },
        { type: 'feature', pattern: 'apps/mobile/src/features/*', capture: ['feature'] },
        { type: 'shared', pattern: 'apps/mobile/src/shared/*', capture: ['lib'] },
        { type: 'platform', pattern: 'apps/mobile/src/platform/*', capture: ['capability'] },
        { type: 'composition', pattern: 'apps/mobile/src/composition' },
        { type: 'config', pattern: 'apps/mobile/src/config' },
      ],
      'boundaries/files': [{ pattern: '**/*.{test,bench}.{ts,tsx}', category: 'test' }],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            { from: { element: { type: '*' } }, allow: { to: { element: { type: 'shared' } } } },
            {
              from: { element: { type: 'route' } },
              allow: { to: { element: { type: 'feature', fileInternalPath: 'index.ts' } } },
            },
            {
              from: { element: { type: 'feature' } },
              allow: {
                to: [
                  // a feature's own internals (ui/, model/, data/)
                  {
                    element: { type: 'feature', captured: { feature: '{{from.element.captured.feature}}' } },
                  },
                  // other features: public API only
                  { element: { type: 'feature', fileInternalPath: 'index.ts' } },
                ],
              },
            },
            {
              from: { element: { type: 'platform' } },
              allow: {
                to: {
                  element: {
                    type: 'platform',
                    captured: { capability: '{{from.element.captured.capability}}' },
                  },
                },
              },
            },
            {
              from: { element: { type: 'composition' } },
              allow: { to: { element: { type: ['feature', 'platform', 'composition', 'config'] } } },
            },
            { from: { element: { type: 'config' } }, allow: { to: { element: { type: 'config' } } } },
            { from: { element: { type: '*' } }, disallow: { to: { file: { categories: 'test' } } } },
          ],
        },
      ],
    },
  },

  // ---- House rules for all TypeScript (STANDARDS §3, §5, §9.1) ----
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'check-file': checkFile },
    rules: {
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        {
          allowDefaultCaseForExhaustiveSwitch: true,
          considerDefaultExhaustiveForUnions: false,
          requireDefaultForNonUnion: true,
        },
      ],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-restricted-syntax': ['error', SYNTAX.try, SYNTAX.enum, SYNTAX.jsonParse],
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Network calls live in adapters (consent + attestation).' },
      ],
      'no-restricted-imports': restricted([], false),
      'check-file/filename-naming-convention': [
        'error',
        { '**/src/**/*.{ts,tsx}': 'KEBAB_CASE' },
        { ignoreMiddleExtensions: true },
      ],
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      // 'modified': an exhaustive switch counts once (STANDARDS §4.3 policy switches)
      complexity: ['error', { max: 10, variant: 'modified' }],
      'max-depth': ['error', 3],
      'max-params': ['error', 3],
      'no-console': 'error',
      'no-param-reassign': ['error', { props: true }],
    },
  },
  {
    files: ['**/*.tsx'],
    rules: { 'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }] },
  },

  // ---- Generated SDK rules: each SDK only inside the adapter folders that declare it ----
  ...sdkFolders.map((folder) => ({
    files: at(`${folder}/**/*.{ts,tsx}`),
    rules: { 'no-restricted-imports': restricted(sdksFor(folder), false) },
  })),

  // ---- Boundary files may catch and use fetch ----
  {
    files: BOUNDARY_FILES,
    rules: {
      'no-restricted-syntax': ['error', SYNTAX.enum, SYNTAX.jsonParse],
      'no-restricted-globals': 'off',
    },
  },

  // ---- Purity in the pure packages (STANDARDS §5) ----
  {
    files: PURE,
    plugins: { functional },
    rules: {
      'functional/no-throw-statements': 'error',
      'functional/immutable-data': ['error', { ignoreClasses: true, ignoreImmediateMutation: true }],
      'functional/no-let': ['error', { allowInForLoopInit: true }],
    },
  },
  { files: at('packages/core/src/errors/**'), rules: { 'functional/no-throw-statements': 'off' } },
  {
    // hot kernels mutate preallocated typed arrays by design; kernels take preallocated outputs
    files: at('**/src/hot/**/*.ts'),
    rules: {
      'functional/immutable-data': 'off',
      'functional/no-let': 'off',
      'max-params': 'off',
      'no-param-reassign': 'off', // kernels write into caller-owned output arrays (found by the M0 fixture)
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },

  // ---- Tests, test helpers and repo scripts ----
  {
    files: at(...TESTS),
    rules: {
      'max-lines': 'off',
      'max-lines-per-function': 'off',
      complexity: 'off',
      '@typescript-eslint/consistent-type-assertions': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-restricted-syntax': 'off',
      'functional/no-throw-statements': 'off',
      'functional/immutable-data': 'off',
      'functional/no-let': 'off',
      'no-restricted-imports': restricted([], true),
    },
  },
  ...sdkFolders.map((folder) => ({
    files: at(...TESTS.map((t) => `${folder}/${t}`)),
    rules: { 'no-restricted-imports': restricted(sdksFor(folder), true) },
  })),
  {
    files: ['scripts/**/*.ts', '**/vitest.config.ts'],
    rules: {
      'no-console': 'off',
      'no-restricted-syntax': ['error', SYNTAX.enum],
      complexity: ['error', { max: 15, variant: 'modified' }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
    },
  },
  prettier,
]);
