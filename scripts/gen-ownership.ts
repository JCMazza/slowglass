/**
 * gen-ownership (O-owned; 06 §11.2 "canonical tree rule"). From scripts/ownership.ts it generates:
 * - docs/engineering/OWNERSHIP.md: the ownership table (who owns which paths, which are frozen);
 * - tooling/generated/ownership.json: frozen globs (merge guard), the feature and platform lists the
 *   ESLint boundaries config and dependency-cruiser read.
 * --check also fails if a required typed stub is missing, or a feature/platform folder exists that the
 * canonical tree does not name (an unowned path).
 * Usage: tsx scripts/gen-ownership.ts [--check]
 */
import { emit, exists, glob, GENERATED_BANNER } from './lib/repo';
import { FEATURES, OWNERSHIP, PLATFORM, type Owner } from './ownership';

const STREAMS: Record<Owner, string> = {
  O: 'Orchestrator (frozen interfaces, root configs, generated files)',
  W1: 'Design system, character, assets',
  W2: 'Local data platform and memory',
  W3: 'AI brain and relay generation path',
  W4: 'Mobile app core',
  W5: 'Money, limits, proactive',
  W6: 'Quality, privacy compliance, release',
};

function table(): string {
  const rows = OWNERSHIP.map(
    (p) => `| \`${p.glob.replaceAll('|', '\\|')}\` | ${p.owner} | ${p.frozen ? 'yes' : ''} |`,
  );
  const legend = Object.entries(STREAMS).map(([k, v]) => `- **${k}**: ${v}`);
  return `<!-- ${GENERATED_BANNER} Source: scripts/ownership.ts. Regenerate with \`pnpm gen\`. -->

# Path ownership (generated)

Canonical tree: \`docs/research/06-local-first-architecture.md\` §11.1–11.3. Work only inside paths your
stream owns; frozen paths change only through O as a proposed diff.

${legend.join('\n')}

| Path (glob) | Owner | Frozen |
|---|---|---|
${rows.join('\n')}
`;
}

function problems(): string[] {
  const out: string[] = [];
  for (const p of OWNERSHIP)
    for (const s of p.stubs ?? []) if (!exists(s)) out.push(`missing typed stub: ${s} (${p.owner})`);
  const known = (base: string, names: readonly string[]): void => {
    for (const dir of glob(`${base}/*/`)) {
      const name = dir.replace(/\/$/, '').split('/').at(-1) ?? '';
      if (!names.includes(name)) out.push(`unowned folder: ${dir} (add it to scripts/ownership.ts)`);
    }
  };
  known('apps/mobile/src/features', Object.keys(FEATURES));
  known('apps/mobile/src/platform', Object.keys(PLATFORM));
  return out;
}

async function main(): Promise<void> {
  const check = process.argv.includes('--check');
  const json = {
    $comment: `${GENERATED_BANNER} Source: scripts/ownership.ts.`,
    frozen: OWNERSHIP.filter((p) => p.frozen).map((p) => p.glob),
    owners: OWNERSHIP.map((p) => ({ glob: p.glob, owner: p.owner })),
    features: Object.keys(FEATURES),
    platform: Object.keys(PLATFORM),
  };
  const results = await Promise.all([
    emit('docs/engineering/OWNERSHIP.md', table(), check),
    emit('tooling/generated/ownership.json', JSON.stringify(json), check),
  ]);
  const issues = problems();
  for (const i of issues) console.error(i);
  if (results.includes(false) || issues.length > 0) process.exit(1);
}

await main();
