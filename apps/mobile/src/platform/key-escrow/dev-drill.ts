/**
 * Key-escrow drill (dev builds only; SPEC-016 lite SG-BACKUP-006). Exercises the native module on this device
 * with a throwaway 32-byte value in the `drill` slot: presence, E2E availability, a local-only round trip,
 * delete, and the port's refusal to store without E2E (checked without writing: the real `bk` slot is never used). Evidence for the Dec 12 key-escrow go/no-go.
 * The bytes are random test bytes, not a real key, and are deleted at the end. Owner: W2.
 */
import { getRandomBytes } from 'expo-crypto';
import type { SpikeReport } from '../../shared/lib/dev-spikes';
import {
  createKeyEscrow,
  createLabelledEscrow,
  type KeyEscrowNative,
  type LabelledEscrow,
} from './key-escrow';
import { loadKeyEscrowNative } from './native';

interface Check {
  readonly pass: boolean;
  readonly line: string;
}

const same = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((x, i) => x === b[i]);
const mark = (pass: boolean): string => (pass ? 'PASS' : 'FAIL');

async function roundTrip(escrow: LabelledEscrow): Promise<Check> {
  const value = getRandomBytes(32);
  const stored = await escrow.store('drill', value, { localOnly: true });
  const back = await escrow.retrieve('drill');
  const pass = stored.ok && back.ok && back.value !== null && same(back.value, value);
  return { pass, line: `${mark(pass)} local round trip: ${stored.ok ? 'stored' : stored.error.code}` };
}

async function deletes(escrow: LabelledEscrow): Promise<Check> {
  const gone = await escrow.destroy('drill');
  const after = await escrow.retrieve('drill');
  const pass = gone.ok && after.ok && after.value === null;
  return { pass, line: `${mark(pass)} delete` };
}

/**
 * The port's E2E gate against this device's real answer (SG-BACKUP-002), without ever touching the `bk` slot:
 * a dev phone may hold a real escrowed backup key there, and a drill must not overwrite or delete it. Only
 * the E2E question reaches the native module; `store` is intercepted and merely recorded.
 */
export async function portGate(native: KeyEscrowNative, os: 'ios' | 'android', e2e: boolean): Promise<Check> {
  let reached = false;
  const guarded: KeyEscrowNative = {
    isEndToEndEncryptionAvailable: () => native.isEndToEndEncryptionAvailable(),
    store: () => {
      reached = true;
      return Promise.resolve(null);
    },
    retrieve: () => Promise.resolve(null),
    remove: () => Promise.resolve(false),
  };
  const r = await createKeyEscrow(guarded, os).store(getRandomBytes(32));
  const pass = e2e ? r.ok && reached : !r.ok && r.error.code === 'NotSupported' && !reached;
  return {
    pass,
    line: `${mark(pass)} port gate: ${r.ok ? 'would store (E2E)' : `refused (${r.error.code})`}`,
  };
}

export async function runEscrowDrill(os: 'ios' | 'android'): Promise<SpikeReport> {
  const native = loadKeyEscrowNative();
  if (native === null) {
    return { id: 'ESC-drill', pass: false, lines: ['FAIL native module KeyEscrow not in this binary'] };
  }
  const escrow = createLabelledEscrow(native);
  const e2e = await escrow.isE2EAvailable();
  const e2eLine = `${mark(e2e.ok)} end-to-end available: ${e2e.ok ? String(e2e.value) : e2e.error.code}`;
  const checks = [
    await roundTrip(escrow),
    await deletes(escrow),
    await portGate(native, os, e2e.ok && e2e.value),
  ];
  return {
    id: 'ESC-drill',
    pass: e2e.ok && checks.every((c) => c.pass),
    lines: ['PASS native module present', e2eLine, ...checks.map((c) => c.line)],
  };
}
