/**
 * Identifiers made on the device: UUIDv7 row ids (time-sortable, the core IdGen shape) and the SPEC-025
 * §6.7.3 support reference. These must be unique, not secret (the support reference is 30 random bits by
 * design); tests inject the byte source.
 * @complexity time O(1) space O(1)
 */
import type { Clock, IdGen } from '@slowglass/core';

type ByteSource = (n: number) => Uint8Array;

/** Not a CSPRNG (the `Random` port lands with the composition root); fine for unique, non-secret ids. */
function defaultBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** RFC 9562 UUIDv7: 48-bit ms timestamp, version 7, variant 10, 74 random bits. */
export function createIdGen(clock: Clock, bytes: ByteSource = defaultBytes): IdGen {
  return {
    uuidv7(): string {
      const b = bytes(16);
      let ms: number = clock.now();
      for (let i = 5; i >= 0; i--) {
        b[i] = ms % 256;
        ms = Math.floor(ms / 256);
      }
      b[6] = 0x70 | ((b[6] ?? 0) & 0x0f);
      b[8] = 0x80 | ((b[8] ?? 0) & 0x3f);
      const h = hex(b);
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    },
  };
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A fresh `K7M-2QX` support reference (6 Crockford base-32 characters, 30 random bits). */
export function newSupportRef(bytes: ByteSource = defaultBytes): string {
  const b = bytes(6);
  const chars = Array.from(b, (x) => CROCKFORD[x % 32] ?? '0').join('');
  return `${chars.slice(0, 3)}-${chars.slice(3)}`;
}
