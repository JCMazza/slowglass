/**
 * Relay Worker entry and composition root (O-owned; STANDARDS §5, §10). The only place that knows concrete
 * adapters (through the generated manifest). Deps are built once per isolate per env.
 * One top-level try/catch maps anything unexpected to `{kind, code}`, logs kind + code only, never
 * `.message`, and never re-throws. Static assets (/v1/health, later /v1/config and legal pages) are served
 * by the asset layer before this Worker runs.
 */
import { EpochMs, ProviderKind, RELAY_DEV_INSTALL_TOKEN_PATH, RELAY_ROUTES } from '@slowglass/contracts';
import { fromPromise, type Clock, type ModelProvider } from '@slowglass/core';
import { RELAY_MODELS } from '../config/models';
import type { AdapterDeps } from './adapters/llm/_shared/deps';
import { createSpentLeases, mintDevInstallToken } from './admission/index';
import { MODEL_FACTORIES, type ManifestProviderKind } from './core/adapters.manifest';
import { parseEnv, type Env, type RelayConfig } from './core/env';
import { classifyThrown } from './core/errors';
import { errorResponse, json } from './core/http';
import { createLogger, workersLogSink } from './core/log';
import { handleChallenge } from './routes/challenge';
import { handleRefresh, type RefreshDeps } from './routes/refresh';
import { handleRegister, type IdentityDeps, type RegisterDeps } from './routes/register';
import { handleTurn, type ExecutionCtx, type TurnDeps } from './routes/turn';

export { InstallDO } from './do/install';
export { HouseholdDO } from './do/household';
export { SpendDO } from './do/spend';
export { ReportDO } from './do/report';
export { TallyDO } from './do/tally';

const clock: Clock = { now: () => EpochMs.parse(Date.now()), monotonicMs: () => performance.now() };

/** Adapter config per provider kind; a kind whose factory rejects its config is simply not registered. */
function adapterConfig(kind: ManifestProviderKind, cfg: RelayConfig): unknown {
  switch (kind) {
    case 'fixture':
      return {};
    case 'ollama':
      return { baseUrl: cfg.ollamaBaseUrl };
    case 'anthropic':
      return { apiKey: cfg.anthropicKey ?? '' };
    case 'openai-compat':
      return {};
  }
}

const isManifestKind = (k: string): k is ManifestProviderKind => Object.hasOwn(MODEL_FACTORIES, k);

function buildProviders(cfg: RelayConfig): ReadonlyMap<ProviderKind, ModelProvider> {
  const out = new Map<ProviderKind, ModelProvider>();
  for (const [kind, create] of Object.entries(MODEL_FACTORIES)) {
    if (!isManifestKind(kind)) continue;
    const pk = ProviderKind.parse(kind);
    const deps: AdapterDeps = {
      fetch: (input, init) => fetch(input, init),
      models: RELAY_MODELS.filter((m) => m.provider === pk),
      nowMs: () => Date.now(),
    };
    const r = create(adapterConfig(kind, cfg), deps);
    if (r.ok) out.set(pk, r.value);
  }
  return out;
}

/** Later steps this isolate has served (SG-LIMIT-025). One per isolate, whatever `env` object a request has. */
const spent = createSpentLeases();

/** Everything the routes need, built once per isolate per env. */
interface Deps {
  readonly turn: TurnDeps;
  readonly identity: RegisterDeps & RefreshDeps;
}

/** The Workers Rate Limiting bindings as one pre-filter; a route without a binding is not filtered. */
function preFilter(env: Env): NonNullable<IdentityDeps['preFilter']> {
  return async (route, key) => {
    const binding = route === 'register' ? env.RL_REGISTER : env.RL_CHALLENGE;
    return binding === undefined ? true : (await binding.limit({ key })).success;
  };
}

function buildDeps(env: Env, cfg: RelayConfig): Deps {
  const log = createLogger(workersLogSink, clock);
  const install = (name: string) => env.INSTALL.getByName(name);
  const turn: TurnDeps = {
    cfg,
    models: RELAY_MODELS,
    providers: buildProviders(cfg),
    log,
    clock,
    admit: (name, req) => install(name).admit(req),
    claim: (name, req) => install(name).claim(req),
    settle: (name, req) => install(name).settle(req),
    spent,
  };
  const identity: Deps['identity'] = {
    cfg,
    clock,
    log,
    preFilter: preFilter(env),
    registration: (day, req) => env.SPEND.getByName(day).registration(req),
    windowCount: (day, req) => env.SPEND.getByName(day).windowCount(req),
    registerInstall: (name, req) => install(name).register(req),
    refreshInstall: (name, req) => install(name).refresh(req),
  };
  return { turn, identity };
}

const depsCache = new WeakMap<Env, Deps>();

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Dev-only token mint (SPEC-005 SG-RELAY-038/039). Two independent conditions, both required: ENVIRONMENT is
 * `dev` AND the request host is a loopback address. A Worker deployed without `--env production` still has
 * ENVIRONMENT=dev, but its public host is never loopback, so the route answers 404 there.
 */
function isDevTokenRequest(request: Request, url: URL, cfg: RelayConfig): boolean {
  return (
    url.pathname === RELAY_DEV_INSTALL_TOKEN_PATH &&
    request.method === 'POST' &&
    cfg.environment === 'dev' &&
    LOOPBACK_HOSTS.has(url.hostname)
  );
}

/**
 * The dev token's install starts with a full pool, like a registered one, so local runs and the eval
 * harness are not met by the cold-start balance. Best effort: without the row the first turn creates it.
 */
async function devInstallToken(env: Env, cfg: RelayConfig): Promise<Response> {
  const nowMs = clock.now();
  const r = await mintDevInstallToken(cfg, nowMs);
  if (!r.ok) return errorResponse(r.error);
  await fromPromise(
    () => env.INSTALL.getByName(r.value.iid).register({ tier: 'probation', warm: true, nowMs }),
    () => null,
  );
  return json(r.value);
}

type Handler = (request: Request, deps: Deps, exec: ExecutionCtx) => Promise<Response>;

/** The Worker-served routes of the frozen RelayRoutes contract that exist so far, by path. */
const HANDLERS: ReadonlyMap<string, { readonly method: 'GET' | 'POST'; readonly run: Handler }> = new Map([
  [RELAY_ROUTES.turn.path, { method: RELAY_ROUTES.turn.method, run: (r, d, x) => handleTurn(r, d.turn, x) }],
  [
    RELAY_ROUTES.challenge.path,
    { method: RELAY_ROUTES.challenge.method, run: (r, d) => handleChallenge(r, d.identity) },
  ],
  [
    RELAY_ROUTES.register.path,
    { method: RELAY_ROUTES.register.method, run: (r, d) => handleRegister(r, d.identity) },
  ],
  [
    RELAY_ROUTES.refresh.path,
    { method: RELAY_ROUTES.refresh.method, run: (r, d) => handleRefresh(r, d.identity) },
  ],
]);

async function route(request: Request, env: Env, exec: ExecutionCtx): Promise<Response> {
  const cfg = parseEnv(env);
  if (!cfg.ok) return errorResponse(cfg.error);
  const deps = depsCache.get(env) ?? buildDeps(env, cfg.value);
  depsCache.set(env, deps);
  const url = new URL(request.url);
  const handler = HANDLERS.get(url.pathname);
  if (handler !== undefined) {
    return request.method === handler.method
      ? handler.run(request, deps, exec)
      : json({ kind: 'validation', code: 'Method' }, 405);
  }
  if (isDevTokenRequest(request, url, cfg.value)) return devInstallToken(env, cfg.value);
  return json({ kind: 'validation', code: 'NotFound' }, 404);
}

export default {
  async fetch(request: Request, env: Env, exec: ExecutionContext): Promise<Response> {
    try {
      return await route(request, env, exec);
    } catch (e) {
      const body = classifyThrown(e);
      workersLogSink.write({
        level: 'error',
        at: Date.now(),
        kind: body.kind === 'provider' ? 'provider' : 'defect',
        code: body.code,
      });
      return json(body, 500);
    }
  },
} satisfies ExportedHandler<Env>;
