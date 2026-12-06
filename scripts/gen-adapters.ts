/**
 * gen-adapters (O-owned; 06 §4.6, STANDARDS §1.2). Reads every adapter.json and generates:
 * - relay/src/core/adapters.manifest.ts and apps/mobile/src/composition/adapters.manifest.ts
 *   (the ProviderKind registry the composition roots import);
 * - tooling/generated/sdk-rules.json (consumed by .dependency-cruiser.cjs and eslint.config.mjs):
 *   each vendor SDK may be imported only inside the adapter folders whose adapter.json lists it;
 * - tooling/adapter.schema.json (editor validation for adapter.json).
 * Usage: tsx scripts/gen-adapters.ts [--check]
 * @complexity time O(A·S) for A adapters and S SDK packages each
 */
import * as z from 'zod';
import { dirname, posix } from 'node:path';
import { emit, glob, GENERATED_BANNER, read } from './lib/repo';

export const AdapterJson = z.strictObject({
  $schema: z.string().optional(),
  providerKind: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/),
  port: z.enum(['model', 'embedding']),
  runtime: z.enum(['relay', 'device']),
  sdkPackages: z.array(z.string().regex(/^(@[a-z0-9-]+\/)?[a-z0-9.-]+$/)),
  owner: z.enum(['O', 'W1', 'W2', 'W3', 'W4', 'W5', 'W6']),
  description: z.string().min(10),
});
export type AdapterJson = z.infer<typeof AdapterJson>;

export interface AdapterEntry extends AdapterJson {
  readonly folder: string;
}

export const ADAPTER_GLOBS = [
  'relay/src/adapters/llm/*/adapter.json',
  'apps/mobile/src/platform/models/*/adapter.json',
  'apps/mobile/src/platform/embedder/adapter.json',
] as const;

export function loadAdapters(): AdapterEntry[] {
  const problems: string[] = [];
  const out: AdapterEntry[] = [];
  for (const file of glob(ADAPTER_GLOBS)) {
    const parsed = AdapterJson.safeParse(JSON.parse(read(file)));
    if (!parsed.success) {
      problems.push(`${file}: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`);
      continue;
    }
    out.push({ ...parsed.data, folder: dirname(file) });
  }
  const kinds = out.filter((a) => a.port === 'model').map((a) => `${a.runtime}:${a.providerKind}`);
  const dupes = kinds.filter((k, i) => kinds.indexOf(k) !== i);
  if (dupes.length > 0) problems.push(`duplicate providerKind per runtime: ${dupes.join(', ')}`);
  if (problems.length > 0) throw new Error(`invalid adapter.json:\n${problems.join('\n')}`);
  return out;
}

const camel = (s: string): string => s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

function manifest(adapters: readonly AdapterEntry[], runtime: 'relay' | 'device', fromDir: string): string {
  const models = adapters.filter((a) => a.runtime === runtime && a.port === 'model');
  const imports = models.map((a) => {
    const relPath = `${posix.relative(fromDir, a.folder)}/index`;
    const spec = relPath.startsWith('.') ? relPath : `./${relPath}`;
    return `import { create as create${camel(`-${a.providerKind}`)} } from '${spec}';`;
  });
  const entries = models.map((a) => `  '${a.providerKind}': create${camel(`-${a.providerKind}`)},`);
  return `/**
 * ${GENERATED_BANNER} Source: adapter.json files (${runtime} runtime). Regenerate with \`pnpm gen\`.
 * The ProviderKind registry (Abstract Factory) imported by the composition root.
 */
${imports.join('\n')}

export const MODEL_FACTORIES = {
${entries.join('\n')}
} as const;

export type ManifestProviderKind = keyof typeof MODEL_FACTORIES;
`;
}

export interface SdkRule {
  readonly sdk: string;
  /** Repo-relative folders (no trailing slash) allowed to import the SDK. */
  readonly allowedIn: readonly string[];
}

export function sdkRules(adapters: readonly AdapterEntry[]): SdkRule[] {
  const by = new Map<string, Set<string>>();
  for (const a of adapters)
    for (const sdk of a.sdkPackages) by.set(sdk, (by.get(sdk) ?? new Set()).add(a.folder));
  // SDKs of adapters that are not installed in v1 still get rules, so a stray import fails at once.
  const reserved: Record<string, string> = {
    ai: 'apps/mobile/src/platform/models',
    '@ai-sdk': 'apps/mobile/src/platform/models',
    '@react-native-ai': 'apps/mobile/src/platform/models',
    'llama.rn': 'apps/mobile/src/platform/models',
  };
  for (const [sdk, folder] of Object.entries(reserved)) if (!by.has(sdk)) by.set(sdk, new Set([folder]));
  return [...by.entries()]
    .map(([sdk, folders]) => ({ sdk, allowedIn: [...folders].sort() }))
    .sort((a, b) => a.sdk.localeCompare(b.sdk));
}

async function main(): Promise<void> {
  const check = process.argv.includes('--check');
  const adapters = loadAdapters();
  const results = await Promise.all([
    emit('relay/src/core/adapters.manifest.ts', manifest(adapters, 'relay', 'relay/src/core'), check),
    emit(
      'apps/mobile/src/composition/adapters.manifest.ts',
      manifest(adapters, 'device', 'apps/mobile/src/composition'),
      check,
    ),
    emit(
      'tooling/generated/sdk-rules.json',
      JSON.stringify({
        $comment: `${GENERATED_BANNER} Source: adapter.json files.`,
        rules: sdkRules(adapters),
      }),
      check,
    ),
    emit('tooling/adapter.schema.json', JSON.stringify(z.toJSONSchema(AdapterJson, { io: 'input' })), check),
  ]);
  if (results.includes(false)) process.exit(1);
}

if (process.argv[1]?.endsWith('gen-adapters.ts')) await main();
