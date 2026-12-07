// BENCH-SAFE-L0-RELAY (SPEC-008): CPU of the relay L0 scan over one last user message, in V8, as a proxy for
// Workers CPU time. Each size runs in a FRESH node process (cold: first call, nothing JIT-warmed), then 20 warm
// repeats. The input is ordinary prose with no lexicon phrase, so the whole text is scanned (worst case).
// Usage: node --import tsx relay/bench/l0-cpu.mjs [chars]   (no args: 8k, the 64,000-char contract cap
// of one message (SPEC-005 SG-RELAY-036), and 256k for the history of the numbers before the cap)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const arg = process.argv[2];
if (arg === undefined) {
  for (const n of ['8192', '64000', '262144']) {
    const r = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), n], {
      encoding: 'utf8',
    });
    process.stdout.write(r.stdout + r.stderr);
  }
  process.exit(0);
}

const { l0Hit } = await import('../src/safety/l0.ts');
const chars = Number(arg);
const prose = 'The kettle sang in the glasshouse while we talked about the garden, and the rain kept on. ';
const text = prose.repeat(Math.ceil(chars / prose.length)).slice(0, chars);

const c = performance.now();
const hit = l0Hit(text);
const cold = performance.now() - c;
if (hit) throw new Error('bench text must not hit');
const warm = [];
for (let i = 0; i < 20; i += 1) {
  const t = performance.now();
  l0Hit(text);
  warm.push(performance.now() - t);
}
warm.sort((a, b) => a - b);
console.log(
  `chars=${chars} | cold ${cold.toFixed(2)} ms | warm p50 ${warm[10].toFixed(2)} ms, p95 ${warm[18].toFixed(2)} ms`,
);
