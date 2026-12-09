/** The production UUIDv7 generator with a seeded random source, and the app-config boundary. */
import { SessionId, TurnId } from '@slowglass/contracts';
import { createFakeClock, createSeededRandom } from '@slowglass/core/testing';
import { NO_RELAY, PERSONA_VERSION, readAppConfig } from '../config/app-config';
import { createUuid7IdGen } from './uuid7-idgen';

const START = 1_765_000_000_000;

describe('createUuid7IdGen', () => {
  test('ids are valid UUIDv7s the contracts accept, carrying the clock time', () => {
    const clock = createFakeClock(START);
    const random = createSeededRandom(11);
    const gen = createUuid7IdGen(clock, (n) => random.bytes(n));
    const id = gen.uuidv7();
    expect(TurnId.safeParse(id).success).toBe(true);
    expect(SessionId.safeParse(id).success).toBe(true);
    expect(parseInt(id.replace(/-/g, '').slice(0, 12), 16)).toBe(START);
  });

  test('1,000 ids from one millisecond are all valid and all different; later ids sort later', () => {
    const clock = createFakeClock(START);
    const random = createSeededRandom(5);
    const gen = createUuid7IdGen(clock, (n) => random.bytes(n));
    const ids = Array.from({ length: 1000 }, () => gen.uuidv7());
    expect(new Set(ids).size).toBe(1000);
    expect(ids.every((id) => TurnId.safeParse(id).success)).toBe(true);
    clock.advance(1);
    expect(ids.every((id) => gen.uuidv7() > id)).toBe(true);
  });

  test('every byte value yields a valid id (the variant nibble is always 8..b)', () => {
    const clock = createFakeClock(START);
    for (const fill of [0x00, 0x0f, 0x7f, 0x80, 0xff]) {
      const id = createUuid7IdGen(clock, (n) => new Uint8Array(n).fill(fill)).uuidv7();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });
});

describe('readAppConfig', () => {
  test('SG-RELAY-047 the dev origin is read from app config `extra`', () => {
    expect(readAppConfig({ relayOrigin: 'http://localhost:8787', eas: {} })).toEqual({
      ok: true,
      value: { relayOrigin: 'http://localhost:8787', personaVersion: PERSONA_VERSION },
    });
  });

  test('SG-RELAY-047 null means this build has no relay', () => {
    expect(readAppConfig({ relayOrigin: null })).toEqual({ ok: true, value: NO_RELAY });
  });

  test.each([
    [undefined],
    [{}],
    [{ relayOrigin: 'ftp://relay.example' }],
    [{ relayOrigin: 'localhost:8787' }],
  ])(
    'SG-RELAY-047 a missing or malformed `extra` (%j) is a typed validation error, never a throw',
    (extra) => {
      const r = readAppConfig(extra);
      expect(r.ok ? null : r.error.kind).toBe('validation');
    },
  );
});
