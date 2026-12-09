/** Composition root wiring with fakes from @slowglass/core/testing (STANDARDS §10, §16). */
import { Defect, err, ok, type KeyVault, type SqlDriver } from '@slowglass/core';
import { createFakeClock } from '@slowglass/core/testing';
import { createContainer } from './container';
import { createLogger, createRingBufferSink } from './ring-logger';

jest.mock('../platform/sqlite/index', () => ({ createExpoSqliteDriver: jest.fn() }));
jest.mock('../platform/secure-store/index', () => ({ createSecureStoreKeyVault: jest.fn() }));

function fakes(openResult: 'ok' | 'fail' = 'ok') {
  const vault: KeyVault = {
    getOrCreate: jest.fn(async () => ok(new Uint8Array(32))),
    get: jest.fn(async () => ok(null)),
    destroy: jest.fn(async () => ok(undefined)),
  };
  const rows = new Map<string, number>([['user_version', 0]]);
  const driver: SqlDriver = {
    open: jest.fn(async () =>
      openResult === 'ok'
        ? ok({ cipherVersion: '4.6.1' })
        : err({ kind: 'storage', code: 'CipherUnavailable' } as const),
    ),
    run: jest.fn(async () => ok({ changes: 0, lastInsertRowId: 0 })),
    all: jest.fn(async () => ok([])),
    first: jest.fn(async () => ok({ user_version: rows.get('user_version') ?? 0 })),
    transaction: jest.fn(async (work) => work(driver)),
    close: jest.fn(async () => ok(undefined)),
  };
  return { clock: createFakeClock(), vault, driver };
}

test('openDb runs the bootstrap once and shares the result', async () => {
  const p = fakes();
  const deps = createContainer(p);
  const [a, b] = await Promise.all([deps.openDb(), deps.openDb()]);
  expect(a).toBe(b);
  expect(a.ok && a.value.cipherVersion).toBe('4.6.1');
  expect(p.driver.open).toHaveBeenCalledTimes(1);
});

test('a failed bootstrap can be retried', async () => {
  const p = fakes('fail');
  const deps = createContainer(p);
  expect((await deps.openDb()).ok).toBe(false);
  await deps.openDb();
  expect(p.driver.open).toHaveBeenCalledTimes(2);
});

test('the model registry comes from the generated manifest', () => {
  expect(createContainer(fakes()).modelProviderKinds).toEqual(['relay']);
});

test('SG-TEL-003 the ring logger keeps the newest 256 records and only kind/code for errors', () => {
  const sink = createRingBufferSink(3);
  const logger = createLogger(createFakeClock(), sink);
  for (let i = 0; i < 5; i++) logger.info('app.start', { coldStartMs: i });
  logger.error({ kind: 'storage', code: 'DiskFull', cause: new Error('secret text') });
  const snap = sink.snapshot();
  expect(snap).toHaveLength(3);
  expect(snap.at(-1)).toMatchObject({ level: 'error', kind: 'storage', code: 'DiskFull' });
  expect(Object.keys(snap.at(-1) ?? {}).sort()).toEqual(['at', 'code', 'kind', 'level']);
  expect(JSON.stringify(snap)).not.toContain('secret text');
});

test('SG-TEL-003 a Defect logs as defect/Defect, never its message', () => {
  const sink = createRingBufferSink();
  createLogger(createFakeClock(), sink).error(new Defect('Unhandled variant: secret text'));
  expect(sink.snapshot()).toEqual([
    expect.objectContaining({ level: 'error', kind: 'defect', code: 'Defect' }),
  ]);
  expect(JSON.stringify(sink.snapshot())).not.toContain('secret');
  expect(JSON.stringify(sink.snapshot())).not.toContain('Unhandled');
});

test('screens get the same driver the bootstrap keyed (no sql means every screen shows notebook-closed)', () => {
  const p = fakes();
  expect(createContainer(p).sql).toBe(p.driver);
});
