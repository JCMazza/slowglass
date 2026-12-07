/**
 * M0 spike S7 (dev only): the ExecuTorch text embedder on RN 0.88 / New Architecture.
 * Candidate per ALGORITHMS §H5: multi-qa-MiniLM-L6-cos-v1 (384-d), XNNPACK int8. Telemetry is turned off
 * before the first download (ALGORITHMS: "ExecuTorch download telemetry must be turned off").
 * Measures download (first run only; cached after), load, the first (cold) embed and warm embed p50/p95.
 * Peak RSS is read from the host with `adb shell dumpsys meminfo` around this probe (see M0-spikes.md).
 * Owner: O (M0 spike); W2 keeps or deletes it.
 */
import { createTextEmbedder, download, models, setTelemetryEnabled } from 'react-native-executorch';
import { fromPromise } from '@slowglass/core';
import { ms, percentile, type SpikeReport } from '../../shared/lib/dev-spikes';

const SENTENCES = [
  'My sister is getting married on Saturday and I still need to find shoes.',
  'The kettle in the glasshouse whistles before the lamps are lit.',
  'I felt more tired than usual after the long walk by the river.',
  'Remind me to pick up the prescription from the pharmacy on Tuesday.',
  'We talked about the garden, the tomatoes and the slugs again.',
] as const;

const WARM_RUNS = 25;

async function warmTimes(embed: (s: string) => Promise<Float32Array>): Promise<number[]> {
  const times: number[] = [];
  for (let i = 0; i < WARM_RUNS; i += 1) {
    const t = performance.now();
    await embed(SENTENCES[i % SENTENCES.length] ?? '');
    times.push(performance.now() - t);
  }
  return times;
}

export async function runEmbedderSpike(): Promise<SpikeReport> {
  setTelemetryEnabled(false);
  const t0 = performance.now();
  const local = await fromPromise(
    () => download(models.textEmbeddings.MULTI_QA_MINILM_L6_COS_V1.XNNPACK_INT8),
    (e) => (e instanceof Error ? e.name : 'download-failed'),
  );
  const t1 = performance.now();
  if (!local.ok) return { id: 'S7', pass: false, lines: [`download failed: ${local.error}`] };
  const runner = await fromPromise(
    () => createTextEmbedder(local.value),
    (e) => (e instanceof Error ? e.name : 'load-failed'),
  );
  const t2 = performance.now();
  if (!runner.ok) return { id: 'S7', pass: false, lines: [`load failed: ${runner.error}`] };
  const first = await runner.value.embed(SENTENCES[0]);
  const t3 = performance.now();
  const warm = await warmTimes(runner.value.embed);
  runner.value.dispose();
  return {
    id: 'S7',
    pass: first.length === 384,
    lines: [
      `download/cache ${ms(t1 - t0)} · load ${ms(t2 - t1)} · dims ${String(first.length)}`,
      `first embed ${ms(t3 - t2)}`,
      `warm p50 ${ms(percentile(warm, 50))} · p95 ${ms(percentile(warm, 95))} (n=${String(WARM_RUNS)})`,
    ],
  };
}
