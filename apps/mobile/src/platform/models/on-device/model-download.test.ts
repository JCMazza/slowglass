/** First-run model download: resumable, Wi-Fi first, checksummed. In-memory fakes only. */
import { ModelDownload, progressPercent, type DownloadState } from './index';
import { config, fakeDownloadDeps, GB, PHONE } from './testing/fake-native';

const PART = '/data/models/test-model-q4.part';
const FINAL = '/data/models/test-model-q4.gguf';

describe('ModelDownload', () => {
  test('SG-MODEL-112 downloads on Wi-Fi, verifies the checksum, then moves the file into place', async () => {
    const f = fakeDownloadDeps({ body: 1000 });
    const d = new ModelDownload(config(), f.deps);
    const seen: DownloadState['phase'][] = [];
    d.subscribe(() => seen.push(d.getSnapshot().phase));
    await expect(d.start({ allowCellular: false })).resolves.toEqual({ phase: 'ready', path: FINAL });
    expect(seen).toContain('downloading');
    expect(seen.slice(-2)).toEqual(['verifying', 'ready']);
    expect(f.files.get(FINAL)).toBe(1000);
    expect(f.files.has(PART)).toBe(false);
    await expect(d.locate()).resolves.toBe(FINAL);
  });

  test('SG-MODEL-110 waits for Wi-Fi on mobile data unless the person allowed it', async () => {
    const f = fakeDownloadDeps({ body: 1000, network: 'cellular' });
    const d = new ModelDownload(config(), f.deps);
    await expect(d.start({ allowCellular: false })).resolves.toMatchObject({ phase: 'waiting-for-wifi' });
    expect(f.ranges).toHaveLength(0);
    await expect(d.start({ allowCellular: true })).resolves.toMatchObject({ phase: 'ready' });
  });

  test('SG-MODEL-110 offline → paused, nothing fetched', async () => {
    const f = fakeDownloadDeps({ body: 1000, network: 'none' });
    await expect(new ModelDownload(config(), f.deps).start({ allowCellular: true })).resolves.toMatchObject({
      phase: 'paused',
    });
    expect(f.ranges).toHaveLength(0);
  });

  test('SG-MODEL-111 a dropped connection keeps the partial file; the next start resumes from that byte', async () => {
    const f = fakeDownloadDeps({ body: 1000, failAt: 500 });
    const d = new ModelDownload(config(), f.deps);
    await expect(d.start({ allowCellular: false })).resolves.toMatchObject({
      phase: 'failed',
      reason: 'network',
      doneBytes: 500,
    });
    const resumed = new ModelDownload(config(), fakeDownloadDeps({ body: 1000 }).deps);
    // same files, healthy network: reuse the map so the partial file is still there
    const g = fakeDownloadDeps({ body: 1000 });
    for (const [k, v] of f.files) g.files.set(k, v);
    const d2 = new ModelDownload(config(), g.deps);
    await expect(d2.init()).resolves.toMatchObject({ phase: 'paused', doneBytes: 500 });
    await expect(d2.start({ allowCellular: false })).resolves.toMatchObject({ phase: 'ready' });
    expect(g.ranges).toEqual([{ fromByte: 500 }]);
    expect(resumed.getSnapshot()).toEqual({ phase: 'absent' });
  });

  test('SG-MODEL-111 pause stops the transfer and keeps what arrived', async () => {
    const f = fakeDownloadDeps({ body: 1000 });
    const d = new ModelDownload(config(), f.deps);
    d.subscribe(() => {
      const s = d.getSnapshot();
      if (s.phase === 'downloading' && s.doneBytes >= 300) void d.pause();
    });
    const s = await d.start({ allowCellular: false });
    expect(s.phase).toBe('paused');
    expect(f.files.get(PART)).toBeGreaterThanOrEqual(300);
    expect(f.files.has(FINAL)).toBe(false);
  });

  test('SG-MODEL-112 a checksum mismatch deletes the file and never marks it ready', async () => {
    const f = fakeDownloadDeps({ body: 1000, hash: 'b'.repeat(64) });
    const d = new ModelDownload(config(), f.deps);
    await expect(d.start({ allowCellular: false })).resolves.toMatchObject({
      phase: 'failed',
      reason: 'checksum',
    });
    expect(f.files.size).toBe(0);
    await expect(d.locate()).resolves.toBeNull();
  });

  test('not enough free space or an unsupported phone fails before any byte', async () => {
    const full = fakeDownloadDeps({ body: 1000, facts: { ...PHONE, freeDiskBytes: 500 } });
    await expect(
      new ModelDownload(config(), full.deps).start({ allowCellular: false }),
    ).resolves.toMatchObject({ reason: 'no-space' });
    const small = fakeDownloadDeps({ body: 1000, facts: { ...PHONE, totalRamBytes: 3 * GB } });
    await expect(
      new ModelDownload(config(), small.deps).start({ allowCellular: false }),
    ).resolves.toMatchObject({ reason: 'unsupported' });
    expect([...full.ranges, ...small.ranges]).toHaveLength(0);
  });

  test('init finds an already verified model; remove deletes it', async () => {
    const f = fakeDownloadDeps({ body: 1000 });
    f.files.set(FINAL, 1000);
    const d = new ModelDownload(config(), f.deps);
    await expect(d.init()).resolves.toEqual({ phase: 'ready', path: FINAL });
    await expect(d.remove()).resolves.toEqual({ phase: 'absent' });
    expect(f.files.size).toBe(0);
  });

  test('progressPercent for the UI', () => {
    expect(progressPercent({ phase: 'downloading', doneBytes: 255, totalBytes: 1000 })).toBe(25);
    expect(progressPercent({ phase: 'ready', path: FINAL })).toBe(100);
    expect(progressPercent({ phase: 'absent' })).toBeNull();
  });
});

describe('ModelDownload: review regressions', () => {
  test('SG-MODEL-111 two overlapping starts share one transfer', async () => {
    const f = fakeDownloadDeps({ body: 1000 });
    const d = new ModelDownload(config(), f.deps);
    const [a, b] = await Promise.all([d.start({ allowCellular: false }), d.start({ allowCellular: false })]);
    expect(a).toEqual(b);
    expect(f.ranges).toHaveLength(1);
  });

  test('remove during a transfer waits for it and ends absent, with no file left', async () => {
    const f = fakeDownloadDeps({ body: 1000 });
    const d = new ModelDownload(config(), f.deps);
    const started = d.start({ allowCellular: false });
    await Promise.resolve();
    await expect(d.remove()).resolves.toEqual({ phase: 'absent' });
    await started;
    expect(d.getSnapshot()).toEqual({ phase: 'absent' });
    expect(f.files.size).toBe(0);
  });

  test('a phone that can never run the model does not download it, even with the flag off', async () => {
    const f = fakeDownloadDeps({ body: 1000, facts: { ...PHONE, abis: ['armeabi-v7a'] } });
    await expect(
      new ModelDownload(config({ enabled: false }), f.deps).start({ allowCellular: false }),
    ).resolves.toMatchObject({ reason: 'unsupported' });
    expect(f.ranges).toHaveLength(0);
  });

  test('a failing device or network probe never rejects, and a throwing listener does not stop the download', async () => {
    const f = fakeDownloadDeps({ body: 1000 });
    const broken = {
      ...f.deps,
      network: async () => {
        throw new Error('no netinfo');
      },
    };
    const d = new ModelDownload(config(), broken);
    d.subscribe(() => {
      throw new Error('listener bug');
    });
    await expect(d.start({ allowCellular: false })).resolves.toMatchObject({ phase: 'waiting-for-wifi' });
    const g = {
      ...f.deps,
      device: async () => {
        throw new Error('no device info');
      },
    };
    await expect(new ModelDownload(config(), g).start({ allowCellular: true })).resolves.toMatchObject({
      reason: 'unsupported',
    });
  });
});
