/**
 * Production IdGen (core port): UUIDv7 (RFC 9562) from the wall clock and a CSPRNG. The composition root
 * injects `expo-crypto`'s `getRandomBytes`; tests inject a seeded source.
 * Layout: 48-bit Unix ms, version 7, 12 random bits, variant 10, 62 random bits. Ids from the same
 * millisecond are unordered among themselves; nothing here needs more than uniqueness and rough time order.
 * @complexity time O(1) space O(1)
 */
import type { Clock, IdGen } from '@slowglass/core';

const RANDOM_BYTES = 10;
const hex = (n: number, width: number): string => n.toString(16).padStart(width, '0');

export function createUuid7IdGen(clock: Pick<Clock, 'now'>, randomBytes: (n: number) => Uint8Array): IdGen {
  return {
    uuidv7() {
      const ms = hex(clock.now(), 12).slice(-12);
      const r = Array.from(randomBytes(RANDOM_BYTES), (b) => hex(b & 0xff, 2)).join('');
      const variant = hex((parseInt(r.slice(3, 4), 16) & 0x3) | 0x8, 1);
      return `${ms.slice(0, 8)}-${ms.slice(8)}-7${r.slice(0, 3)}-${variant}${r.slice(4, 7)}-${r.slice(8, 20)}`;
    },
  };
}
