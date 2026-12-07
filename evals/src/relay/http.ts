/**
 * Network boundary of the harness (the relay and the local Ollama judge). `fetch` lives only here; the
 * rest of the harness takes `HttpPort`, so tests run against in-memory streams. The cost guard
 * (cost/guard.ts) checks every URL before the CLI builds this port.
 */
import { err, ok, type HarnessError, type Result } from '../lib/result';

export interface HttpRequest {
  readonly url: string;
  readonly body: string;
  readonly signal: AbortSignal;
  /** Extra request headers (the relay install token). Never logged. */
  readonly headers?: Readonly<Record<string, string>>;
}

export interface HttpResponse {
  readonly status: number;
  /** Next decoded text chunk, `null` at the end of the body. */
  read(): Promise<Result<string | null, HarnessError>>;
}

export type HttpPort = (req: HttpRequest) => Promise<Result<HttpResponse, HarnessError>>;

const unreachable = (where: string): HarnessError => ({ kind: 'network', code: 'Unreachable', where });

function bodyReader(res: Response, where: string): HttpResponse['read'] {
  const reader = res.body?.getReader();
  const dec = new TextDecoder();
  return async () => {
    if (reader === undefined) return ok(null);
    return reader.read().then(
      (r) => {
        if (r.done) return ok(null);
        const bytes: unknown = r.value;
        return ok(bytes instanceof Uint8Array ? dec.decode(bytes, { stream: true }) : '');
      },
      () => err({ kind: 'network', code: 'BadStream', where }),
    );
  };
}

export const fetchHttp: HttpPort = async (req) => {
  const where = new URL(req.url).pathname;
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...req.headers },
    body: req.body,
    signal: req.signal,
  };
  // eslint-disable-next-line no-restricted-globals -- the harness's one network adapter; URLs pass the cost guard first
  return fetch(req.url, init).then(
    (res): Result<HttpResponse, HarnessError> => ok({ status: res.status, read: bodyReader(res, where) }),
    () => err(unreachable(where)),
  );
};
