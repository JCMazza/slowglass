/**
 * Tombstone keys (SPEC-035 SG-MEM-026/027; memory-contracts invariant 4; ALGORITHMS H15). A tombstone holds
 * `HMAC-SHA256(K_t, canonical(spo))`: 32 bytes, no text, no vector. K_t lives in the KeyVault (device only);
 * the hasher is injected so features never touch keys or crypto libraries directly.
 */
import { ok, type AsyncResult, type StorageError } from '@slowglass/core';

/** Keyed hash of a canonical fact. Production: K_t from the vault + react-native-quick-crypto (see SPEC-035 §6.1). */
export type TombstoneHasher = (canonical: string) => AsyncResult<Uint8Array, StorageError>;

export interface Spo {
  /** The subject entity's uid (stable across versions and backups). */
  readonly subject: string;
  readonly predicate: string;
  /** `object_text` when the note has one, otherwise the note's text (an amended note's text is the object). */
  readonly object: string;
}

const SEP = '\u001f';

/** NFKC, lower case, inner whitespace collapsed, trimmed. O(len). */
function normalise(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** The canonical form hashed into a tombstone. Unit separators keep fields from running together. O(len). */
export function canonical(spo: Spo): string {
  return [normalise(spo.subject), normalise(spo.predicate), normalise(spo.object)].join(SEP);
}

/**
 * Builds a hasher from a key source (read once, then kept in memory) and an HMAC-SHA256 primitive.
 * @complexity time O(len) per call after the first key read; space O(1)
 */
export function createTombstoneHasher(deps: {
  readonly key: () => AsyncResult<Uint8Array, StorageError>;
  readonly hmacSha256: (key: Uint8Array, data: Uint8Array) => Uint8Array;
}): TombstoneHasher {
  let key: Uint8Array | null = null;
  const encoder = new TextEncoder();
  return async (text) => {
    if (key !== null) return ok(deps.hmacSha256(key, encoder.encode(text)));
    const read = await deps.key();
    if (!read.ok) return read;
    key = read.value;
    return ok(deps.hmacSha256(read.value, encoder.encode(text)));
  };
}
