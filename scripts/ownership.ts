/**
 * The canonical tree (06 §11.1) with exclusive path ownership (06 §11.2) and the frozen interfaces
 * (06 §11.3). This file is the single source: scripts/gen-ownership.ts generates the ownership table,
 * the lint globs and the boundary element lists from it. O-owned.
 */
export type Owner = 'O' | 'W1' | 'W2' | 'W3' | 'W4' | 'W5' | 'W6';

export interface OwnedPath {
  /** Glob, repo-relative, forward slashes. */
  readonly glob: string;
  readonly owner: Owner;
  /** Frozen interface: changes only through O as a proposed diff. */
  readonly frozen?: true;
  /** Files that must exist (typed stubs created in M0). */
  readonly stubs?: readonly string[];
}

export const FEATURES = {
  chat: 'W4',
  notebook: 'W4',
  rituals: 'W4',
  errands: 'W4',
  onboarding: 'W4',
  privacy: 'W4',
  settings: 'W4',
  safety: 'W4',
  home: 'W4',
  sit: 'W4',
  customization: 'W1',
  paywall: 'W5',
  proactive: 'W5',
} as const satisfies Record<string, Owner>;

export const PLATFORM = {
  sqlite: 'W2',
  'secure-store': 'W2',
  'key-escrow': 'W2',
  embedder: 'W2',
  'backup-targets': 'W2',
  models: 'W3',
  notifications: 'W5',
  'background-task': 'W5',
  widgets: 'W5',
  attest: 'W5',
  purchases: 'W5',
  telemetry: 'W6',
} as const satisfies Record<string, Owner>;

const featurePaths: OwnedPath[] = Object.entries(FEATURES).map(([f, owner]) => ({
  glob: `apps/mobile/src/features/${f}/**`,
  owner,
  stubs: [`apps/mobile/src/features/${f}/index.ts`],
}));
const platformPaths: OwnedPath[] = Object.entries(PLATFORM).map(([c, owner]) => ({
  glob: `apps/mobile/src/platform/${c}/**`,
  owner,
  stubs:
    c === 'models'
      ? ['apps/mobile/src/platform/models/relay/index.ts']
      : [`apps/mobile/src/platform/${c}/index.ts`],
}));

const relayRoutes = (owner: Owner, names: readonly string[]): OwnedPath[] =>
  names.map((n) => ({ glob: `relay/src/routes/${n}.ts`, owner, stubs: [`relay/src/routes/${n}.ts`] }));
const pkg = (name: string, owner: Owner): OwnedPath => ({
  glob: `packages/${name}/src/**`,
  owner,
  stubs: [`packages/${name}/src/index.ts`],
});

export const OWNERSHIP: readonly OwnedPath[] = [
  // ---- O: frozen interfaces (06 §11.3) ----
  { glob: 'packages/contracts/**', owner: 'O', frozen: true, stubs: ['packages/contracts/src/index.ts'] },
  { glob: 'packages/core/src/result.ts', owner: 'O', frozen: true, stubs: ['packages/core/src/result.ts'] },
  {
    glob: 'packages/core/src/errors/**',
    owner: 'O',
    frozen: true,
    stubs: ['packages/core/src/errors/index.ts'],
  },
  {
    glob: 'packages/core/src/ports/**',
    owner: 'O',
    frozen: true,
    stubs: ['packages/core/src/ports/model.ts'],
  },
  {
    glob: 'packages/core/src/testing/**',
    owner: 'O',
    frozen: true,
    stubs: ['packages/core/src/testing/index.ts'],
  },
  { glob: 'packages/core/src/validate.ts', owner: 'O', frozen: true },
  { glob: '**/adapters.manifest.ts', owner: 'O', frozen: true },
  { glob: 'tooling/generated/**', owner: 'O', frozen: true },
  {
    glob: '{tsconfig.base.json,eslint.config.mjs,.dependency-cruiser.cjs,.prettierrc.json,.prettierignore,knip.json,turbo.json,pnpm-workspace.yaml,lefthook.yml,.npmrc,.nvmrc,.gitattributes,renovate.json}',
    owner: 'O',
    frozen: true,
  },
  { glob: '{pnpm-lock.yaml,**/package.json}', owner: 'O', frozen: true },
  {
    glob: 'apps/mobile/{app.config.ts,plugins/**,src/composition/**,src/routes.ts,src/config/device-models.ts}',
    owner: 'O',
    frozen: true,
    stubs: [
      'apps/mobile/src/routes.ts',
      'apps/mobile/src/composition/index.ts',
      'apps/mobile/src/config/device-models.ts',
    ],
  },
  { glob: 'eas.json', owner: 'O', frozen: true },
  {
    glob: 'relay/{wrangler.jsonc,src/index.ts,src/core/**,config/**}',
    owner: 'O',
    frozen: true,
    stubs: ['relay/src/index.ts', 'relay/src/core/index.ts', 'relay/config/models.ts'],
  },
  { glob: 'evals/eval-lock.json', owner: 'O', frozen: true },
  {
    glob: '{.github/workflows/ci.yml,CLAUDE.md,specs/constitution.md,docs/adr/000*.md,docs/adr/001[0-2]*.md}',
    owner: 'O',
    frozen: true,
  },
  {
    glob: 'scripts/{spec-lint,spec-trace,gen-adapters,gen-ownership,ownership,check-lint-fixtures}.ts',
    owner: 'O',
    stubs: [
      'scripts/gen-ownership.ts',
      'scripts/gen-adapters.ts',
      'scripts/spec-lint.ts',
      'scripts/spec-trace.ts',
    ],
  },
  { glob: '{scripts/lib/**,tooling/**}', owner: 'O' },
  {
    glob: '{scripts/{merge-guard,ship}.ts,docs/engineering/**,docs/adr/**,osv-scanner.toml}',
    owner: 'O',
  },
  // ---- W1: design system, character, assets ----
  pkg('design-system', 'W1'),
  pkg('character', 'W1'),
  { glob: '{tools/rig-export/**,assets-src/**,design/**,docs/design/**}', owner: 'W1' },
  { glob: 'apps/mobile/assets/{fonts,rig,sounds,images}/**', owner: 'W1' },
  { glob: 'apps/mobile/app/{(dev),(customize)}/**', owner: 'W1' },
  // ---- W2: local data platform and memory ----
  pkg('storage', 'W2'),
  pkg('memory', 'W2'),
  pkg('backup-core', 'W2'),
  { glob: 'apps/mobile/modules/key-escrow/**', owner: 'W2' },
  // ---- W3: AI brain and relay generation path ----
  pkg('companion-brain', 'W3'),
  pkg('persona-artifacts', 'W3'),
  { glob: 'packages/core/src/llm/**', owner: 'W3' },
  ...relayRoutes('W3', ['turn', 'embed']),
  {
    glob: 'relay/src/{adapters,persona,retry,safety}/**',
    owner: 'W3',
    stubs: [
      'relay/src/adapters/llm/anthropic/index.ts',
      'relay/src/adapters/llm/openai-compat/index.ts',
      'relay/src/adapters/llm/ollama/index.ts',
      'relay/src/adapters/llm/fixture/index.ts',
      'relay/src/adapters/llm/_shared/index.ts',
      'relay/src/persona/index.ts',
      'relay/src/retry/index.ts',
      'relay/src/safety/index.ts',
    ],
  },
  { glob: 'scripts/sync-anthropic-caps.ts', owner: 'W3' },
  // ---- W4: mobile app core ----
  {
    glob: 'apps/mobile/app/{_layout.tsx,(onboarding),(home),(chat),(notebook),(rituals),(errands),(settings)}/**',
    owner: 'W4',
  },
  {
    glob: 'apps/mobile/src/shared/**',
    owner: 'W4',
    stubs: ['apps/mobile/src/shared/ui/index.ts', 'apps/mobile/src/shared/lib/index.ts'],
  },
  // ---- W5: money, limits, proactive ----
  {
    glob: 'relay/src/{admission,do}/**',
    owner: 'W5',
    stubs: [
      ...['attest', 'token', 'bucket', 'lease', 'breaker'].map((a) => `relay/src/admission/${a}/index.ts`),
      ...['install', 'household', 'spend', 'report', 'tally'].map((d) => `relay/src/do/${d}.ts`),
    ],
  },
  ...relayRoutes('W5', ['challenge', 'register', 'refresh', 'reports', 'tally', 'forget-device']),
  { glob: 'packages/core/src/proactive/**', owner: 'W5' },
  { glob: 'apps/mobile/app/(paywall)/**', owner: 'W5' },
  // ---- W6: quality, privacy compliance, release ----
  pkg('privacy', 'W6'),
  {
    glob: '{evals/**,.maestro/**,privacy/**,apps/web/**,.semgrep/**,.gitleaks.toml,codemagic.yaml}',
    owner: 'W6',
  },
  { glob: '.github/workflows/{e2e,nightly,release,security-nightly,post-push-audit}.yml', owner: 'W6' },
  { glob: 'scripts/{store-check,so-align-check}.ts', owner: 'W6' },
  { glob: '{docs/release/**,docs/runbooks/**}', owner: 'W6' },
  ...featurePaths,
  ...platformPaths,
];
