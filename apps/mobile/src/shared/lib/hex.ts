/** Lowercase hex codec for key bytes (DEK → SQLCipher raw key, SecureStore values). Never log the output. */
const HEX = /^[0-9a-f]+$/;

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

/** Returns null for anything that is not an even-length lowercase hex string of `byteLength` bytes. */
export function fromHex(text: string, byteLength: number): Uint8Array | null {
  if (text.length !== byteLength * 2 || !HEX.test(text)) return null;
  const out = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) out[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16);
  return out;
}
