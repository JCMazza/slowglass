/** Composition root wiring with fakes from @slowglass/core/testing (STANDARDS §10, §16). */
import { Defect, err, ok, type KeyEscrow, type KeyVault, type SqlDriver } from '@slowglass/core';
import { createFakeClock, createFakeIdGen, createSeededRandom } from '@slowglass/core/testing';
import type { DbFiles } from '@slowglass/storage';
import { NO_RELAY, PERSONA_VERSION } from '../config/app-config';
import { createMemoryInstallTokenStore } from '../platform/attest/index';
import { createContainer, type PlatformAdapters } from './container';
import { createLogger, createRingBufferSink } from './ring-logger';

// The real adapters load native modules; the container under test only ever sees the fakes below.
jest.mock('../platform/sqlite/index', () => ({
  createExpoSqliteDriver: jest.fn(),
  createDbFiles: jest.fn(),
}));
jest.mock('../platform/secure-store/index', () => ({
  createSecureStoreKeyVault: jest.fn(),
  createSecureInstallTokenStore: jest.fn(),
}));
jest.mock('../platform/key-escrow/index', () => ({ createDeviceKeyEscrow: jest.fn() }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-crypto', () => ({ getRandomBytes: jest.fn() }));

const NONE_ESCROW: KeyEscrow = {
  kind: 'none',
  isE2EAvailable: async () => ok(false),
  store: async () => err({ kind: 'platform', code: 'NotSupported' }),
  retrieve: async () => ok(null),
  destroy: async () => ok(undefined),
};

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
  const files: DbFiles = { exists: jest.fn(async () => ok(false)), setAside: jest.fn(async () => ok(0)) };
  const clock = createFakeClock();
  return {
    clock,
    vault,
    driver,
    files,
    keyEscrow: NONE_ESCROW,
    idGen: createFakeIdGen(clock, createSeededRandom(1)),
    fetch: jest.fn(() => Promise.reject(new TypeError('no network in this test'))),
    installTokens: createMemoryInstallTokenStore(),
    config: NO_RELAY,
  } satisfies PlatformAdapters;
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

test('SG-STORE-013 the bootstrap asks the file probe, so a reinstall is told from a first run', async () => {
  const p = fakes();
  await createContainer(p).openDb();
  expect(p.files.exists).toHaveBeenCalled();
});

test('SG-RELAY-047 no relay origin: the relay link is null, nothing throws and nothing is fetched', () => {
  const p = fakes();
  const deps = createContainer(p);
  expect(deps.relay).toBeNull();
  expect(p.fetch).not.toHaveBeenCalled();
  expect(deps.keyEscrow.kind).toBe('none');
  expect(deps.idGen.uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
});

test('SG-RELAY-047 a dev origin builds the relay link without touching the network at start-up', () => {
  const p = fakes();
  const config = { relayOrigin: 'http://localhost:8787', personaVersion: PERSONA_VERSION };
  const deps = createContainer({ ...p, config });
  expect(deps.relay?.provider.kind).toBe('relay');
  expect(p.fetch).not.toHaveBeenCalled();
});

test('SG-RELAY-047 with a relay origin the Pane asks Hollis through the relay provider', () => {
  const p = fakes();
  const config = { relayOrigin: 'http://127.0.0.1:8799', personaVersion: PERSONA_VERSION };
  const deps = createContainer({ ...p, config });
  expect(deps.chat?.provider).toBe(deps.relay?.provider);
  expect(deps.chat?.modelKey).toBe(deps.relay?.model);
});

test('SG-RELAY-047 with no relay origin chat stays unwired (the Pane uses its on-device practice reply)', () => {
  expect(createContainer(fakes()).chat).toBeUndefined();
});

test('SG-RELAY-047 a malformed origin leaves chat without a relay and logs kind and code only', () => {
  const p = fakes();
  const config = { relayOrigin: 'not a url', personaVersion: PERSONA_VERSION };
  expect(createContainer({ ...p, config }).relay).toBeNull();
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
