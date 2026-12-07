/**
 * gen-l0 (O-owned): prebuilds the relay L0 crisis automaton from relay/src/safety/l0-lexicon.ts into
 * relay/src/safety/l0.generated.ts (CSR typed arrays), so the Worker does no build work per isolate.
 * Usage: tsx scripts/gen-l0.ts [--check]
 * @complexity time O(total pattern length · σ)
 */
import { buildL0 } from '../relay/src/safety/l0-build';
import { L0_LEXICON_VERSION, L0_PATTERNS } from '../relay/src/safety/l0-lexicon';
import { emit, GENERATED_BANNER } from './lib/repo';

const OUT = 'relay/src/safety/l0.generated.ts';

function render(): string {
  const a = buildL0(L0_PATTERNS);
  const arr = (name: string, type: string, values: readonly number[]): string =>
    `export const ${name} = new ${type}([${values.join(', ')}]);`;
  const big =
    Math.max(...a.edgeTarget, ...a.fail, a.edgeChar.length) > 0xffff ? 'Uint32Array' : 'Uint16Array';
  return [
    `/** ${GENERATED_BANNER} Source: relay/src/safety/l0-lexicon.ts (${L0_LEXICON_VERSION}). Regenerate with \`pnpm gen\`. */`,
    arr('L0_EDGE_START', big, a.edgeStart),
    arr('L0_EDGE_CHAR', 'Uint8Array', a.edgeChar),
    arr('L0_EDGE_TARGET', big, a.edgeTarget),
    arr('L0_FAIL', big, a.fail),
    arr('L0_ACCEPT', 'Uint8Array', a.accept),
    '',
  ].join('\n');
}

const check = process.argv.includes('--check');
if (!(await emit(OUT, render(), check))) process.exitCode = 1;
