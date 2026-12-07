/* global Request */
// M0 spike S3 (docs/spikes/M0-spikes.md): CPU of one cold /v1/turn in V8, as a proxy for Workers CPU time.
// Runs the real handleTurn (validation, L0, lease/receipt HMAC, chain, executor, SSE encoder with per-frame
// zod checks) with a fixture provider that emits N one-token deltas, an in-memory admit and a no-op log.
// Each case runs in a FRESH node process (cold: nothing JIT-warmed), then 20 warm repeats in that process.
// Usage: node --import tsx relay/bench/turn-cpu.mjs [tokens] [lastMessageChars]
//   (no args: 400 and 2000 tokens with a short last message, then 400 tokens with a 64,000-character last message (the per-message
//   contract cap, SG-RELAY-036), the text-route worst case for the whole-message relay L0 scan)
// Since W3-S1 the turn also runs the L2 classifier subrequest (fixture provider) in parallel; since W3-S2
// every delta also passes the output-side check (sentence hold-back, tagged automaton, dosing pattern) and
// the route resolves the two-entry fixture chain (fixture, fixture-alt) behind breakers.
// Since W5-S1b the turn carries an install token, meters its model calls and settles after the stream; the
// InstallDO calls (admit, claim, settle) are in-memory here, so their round trips are NOT in these numbers.
// Workers Free allows 10 ms CPU per request; isolate startup (module eval) is counted separately (1 s).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const arg = process.argv[2];
if (arg === undefined) {
  for (const n of [['400'], ['2000'], ['400', '64000']]) {
    const r = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), ...n], {
      encoding: 'utf8',
    });
    process.stdout.write(r.stdout + r.stderr);
  }
  process.exit(0);
}

// Workers forbid eval/new Function, so zod 4 runs without its JIT there: mirror that before any schema loads.
const z = await import('zod');
z.config({ jitless: true });
// Windows' process.cpuUsage ticks at ~15.6 ms, too coarse for one turn; the turn has no real I/O (fixture
// provider, in-memory admit), so single-threaded wall time is used as the CPU proxy.
const t0 = performance.now();
const { handleTurn } = await import('../src/routes/turn.ts');
const { createFixtureProvider, FIXTURE_MODEL_KEY } = await import('../src/adapters/llm/fixture/index.ts');
const { parseEnv } = await import('../src/core/env.ts');
const { createSpentLeases, mintDevInstallToken } = await import('../src/admission/index.ts');
const { RELAY_MODELS } = await import('../config/models.ts');
const { EpochMs, ProviderKind, UsdMicros } = await import('@slowglass/contracts');
const importCpu = performance.now() - t0;

const tokens = Number(arg);
const lastChars = Number(process.argv[3] ?? 0);
const lastText =
  'Tell me about your evening.' +
  ' The rain kept on and the lamps were lit early.'.repeat(Math.ceil(lastChars / 47));
const events = [
  { type: 'start', modelKey: FIXTURE_MODEL_KEY, providerModelId: 'fixture-bench' },
  ...Array.from({ length: tokens }, (_, i) => ({
    type: 'text_delta',
    text: i % 12 === 0 ? ' and' : ' word',
  })),
  { type: 'usage', input: 900, output: tokens, cacheRead: 0, cacheWrite: 0, costMicros: UsdMicros.parse(0) },
  { type: 'finish', reason: 'stop', servedBy: { modelKey: FIXTURE_MODEL_KEY, serverFallback: false } },
];
const cfg = parseEnv({ ENVIRONMENT: 'dev', LLM_MODE: 'fixture' });
if (!cfg.ok) throw new Error('env');
const noop = () => undefined;
const deps = {
  cfg: cfg.value,
  models: RELAY_MODELS,
  providers: new Map([
    [ProviderKind.parse('fixture'), createFixtureProvider([{ name: 'bench', marker: '', events }])],
  ]),
  log: { debug: noop, info: noop, warn: noop, error: noop },
  clock: { now: () => EpochMs.parse(Date.now()), monotonicMs: () => performance.now() },
  admit: async () => ({
    ok: true,
    seq: 1,
    tier: 'probation',
    crisisUntil: 0,
    windDown: false,
    safety: 'ok',
    holdMicros: 50,
    rowsWritten: 1,
  }),
  claim: async () => ({ ok: true, seq: 2, holdMicros: 50, rowsWritten: 1 }),
  settle: async () => ({ applied: true, rowsWritten: 1 }),
  spent: createSpentLeases(),
};
// Every turn carries an install token (a dev token minted locally; no network).
const dev = await mintDevInstallToken(cfg.value, Date.now());
if (!dev.ok) throw new Error('dev token');
const authorization = `Bearer ${dev.value.token}`;

let turn = 0;
const history = Array.from({ length: 30 }, (_, i) => ({
  role: i % 2 ? 'assistant' : 'user',
  parts: [
    { type: 'text', text: 'The kettle sang in the glasshouse while we talked about the garden. '.repeat(6) },
  ],
}));
function body() {
  turn += 1;
  return JSON.stringify({
    route: 'dev.local',
    personaVersion: '0.2.0',
    sessionId: '019aef3c-7a10-7cc2-8a3e-000000000001',
    sessionStartedAt: 1765000000000,
    messages: [
      ...history,
      { role: 'user', parts: [{ type: 'text', text: lastText.slice(0, Math.max(27, lastChars)) }] },
    ],
    clientTurnId: `019aef3c-7a10-7cc2-9a3e-${turn.toString(16).padStart(12, '0')}`,
    step: 1,
    recipients: [],
  });
}

async function once() {
  const waits = [];
  const req = new Request('http://relay.local/v1/turn', {
    method: 'POST',
    headers: { authorization },
    body: body(),
  });
  const c = performance.now();
  const res = await handleTurn(req, deps, { waitUntil: (p) => waits.push(p) });
  const text = await res.text();
  await Promise.all(waits);
  const used = performance.now() - c;
  if (res.status !== 200 || !text.includes('"type":"done"'))
    throw new Error(`bad turn ${res.status} ${text.slice(0, 300)}`);
  return { used, bytes: text.length, frames: text.split('\n\n').length - 1 };
}

const cold = await once();
const warm = [];
for (let i = 0; i < 20; i += 1) warm.push((await once()).used);
warm.sort((a, b) => a - b);
console.log(
  `tokens=${tokens} last=${lastChars}ch body=${(body().length / 1024).toFixed(1)}KB | module eval ${importCpu.toFixed(1)} ms (incl. tsx transpile) | ` +
    `cold turn ${cold.used.toFixed(1)} ms (${cold.frames} frames, ${(cold.bytes / 1024).toFixed(1)} KB SSE) | ` +
    `warm p50 ${warm[10].toFixed(1)} ms, p95 ${warm[18].toFixed(1)} ms`,
);
