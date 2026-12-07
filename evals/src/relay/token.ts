/**
 * The install token every `/v1/turn` request needs (SPEC-006 SG-LIMIT-017; SG-GPF-114). A free run talks to
 * a loopback `wrangler dev`, whose `POST /v1/dev/install-token` mints a probation token (SPEC-005
 * SG-RELAY-038). The token is held in memory for the run and is never written or logged.
 * @complexity time O(response bytes) space O(token)
 */
import * as z from 'zod';
import { parseAndValidate } from '../lib/parse';
import { err, ok, type HarnessError, type Result } from '../lib/result';
import type { HttpPort } from './http';

const PATH = '/v1/dev/install-token';
const DevToken = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{16,1024}$/u) });

/** The `Authorization` header value for a fresh dev install. */
export async function devAuthorization(
  http: HttpPort,
  relayUrl: string,
): Promise<Result<string, HarnessError>> {
  const url = `${relayUrl.replace(/\/+$/u, '')}${PATH}`;
  const res = await http({ url, body: '{}', signal: new AbortController().signal });
  if (!res.ok) return res;
  if (res.value.status !== 200)
    return err({ kind: 'network', code: 'BadStatus', where: `${PATH} ${String(res.value.status)}` });
  let text = '';
  for (;;) {
    const chunk = await res.value.read();
    if (!chunk.ok) return chunk;
    if (chunk.value === null) break;
    text += chunk.value;
  }
  const parsed = parseAndValidate(DevToken, text, PATH);
  return parsed.ok ? ok(`Bearer ${parsed.value.token}`) : parsed;
}
