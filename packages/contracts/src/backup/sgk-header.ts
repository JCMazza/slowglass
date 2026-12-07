/**
 * The `.sgk` ("Glasshouse Keepsake") snapshot header (06-raw-backup-sync §3.2). The header is canonical
 * JSON authenticated as AAD of every chunk. It carries no household id, no counts by type and no names.
 * Binary framing: magic "SGLASS\0" + formatVersion(u8), headerLen u32 LE, header, then AES-256-GCM chunks.
 */
import * as z from 'zod';

export const SGK_MAGIC = 'SGLASS\u0000';
export const SGK_FORMAT_VERSION = 1;
export const SGK_MAX_HEADER_BYTES = 16 * 1024;

const B64 = z.base64().max(1024);

export const SgkWrap = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('escrow'), wrappedCEK: B64 }).readonly(),
  z.strictObject({ kind: z.literal('spare-key'), salt: B64, wrappedBK: B64 }).readonly(),
  z
    .strictObject({
      kind: z.literal('passphrase'),
      kdf: z
        .strictObject({
          alg: z.literal('argon2id'),
          m: z.int().min(19_456),
          t: z.int().min(2),
          p: z.int().min(1),
        })
        .readonly(),
      salt: B64,
      wrappedBK: B64,
    })
    .readonly(),
]);
export type SgkWrap = z.infer<typeof SgkWrap>;

export const SgkHeader = z
  .strictObject({
    fmt: z.literal(SGK_FORMAT_VERSION),
    suite: z.literal('A256GCM-STREAM-1MiB'),
    createdAt: z.int().nonnegative(),
    appVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    schemaVersion: z.int().nonnegative(),
    platform: z.enum(['ios', 'android']),
    chunkSize: z.literal(1_048_576),
    chunkCount: z.int().min(1).max(1_000_000),
    wraps: z.array(SgkWrap).min(1).max(3).readonly(),
  })
  .readonly();
export type SgkHeader = z.infer<typeof SgkHeader>;
