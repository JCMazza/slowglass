/**
 * The one route table (06 §4.5). Each chain entry carries its locality: the device router resolves
 * `device` entries itself and delegates `relay` entries to the relay provider. Device code names a
 * RouteId, never a model ID. Remote config may reorder or disable entries, never add an unlocked pair.
 *
 * Dev (founder override, M0 brief): every `chat.*` route defaults to the local Ollama model behind the
 * dev relay, then the fixture provider. Production refuses the `dev` and `fixture` modes.
 */
import type { ModelKey, RouteId } from '../ids';
import type { Purpose } from '../privacy/purpose';
import type { Effort } from '../model/capabilities';

export type ChainLocality = 'device' | 'relay';
export interface ChainEntry {
  readonly locality: ChainLocality;
  readonly modelKey: ModelKey;
}

export type Need = 'input.image' | 'tools' | 'tools.serverTools.web_search' | 'output.json';
export type Degrade = 'letter-later' | 'crisis-lines-authored' | 'defer' | 'none';
export type ShedAt = 'R70' | 'L1|R70';

export interface RouteSpec {
  readonly chain: readonly ChainEntry[];
  readonly maxOut: number;
  /** Per-route body cap enforced at relay entry: 256 KB for text routes, 4 MB where the chain takes images. */
  readonly bodyCapKb: number;
  readonly degrade: Degrade;
  readonly effort?: Effort;
  readonly escalateOn?: readonly ('refusal' | 'sensitivity:health')[];
  readonly needs?: readonly Need[];
  readonly output?: 'json';
  /** 'safety': debits the safety bucket (relay-evidenced crisis turns only). */
  readonly bucket?: 'safety';
  /** Available in every tier, including probation. */
  readonly allTiers?: boolean;
  readonly background?: boolean;
  readonly shedAt?: ShedAt;
  /** Relay-internal subrequest; a device request naming it is rejected. */
  readonly internal?: boolean;
  readonly jitConsent?: Purpose;
  readonly warmupSonnetTurns?: number;
  /** Only served when the relay runs with LLM_MODE=dev (never in production). */
  readonly devOnly?: boolean;
}

// The brands are minted here, in contracts, which is the one place allowed to assert them (STANDARDS §3).
const key = (k: string): ModelKey => k as ModelKey;
const relay = (k: string): ChainEntry => ({ locality: 'relay', modelKey: key(k) });

export const MODEL_KEYS = {
  claudeHaiku: key('claude-haiku'),
  claudeSonnet: key('claude-sonnet'),
  /** Local model served by Ollama on the dev machine (OpenAI-compatible API at localhost:11434). */
  ollamaLocal: key('ollama-local'),
  fixture: key('fixture'),
} as const;

const TEXT_CAP_KB = 256;
const IMAGE_CAP_KB = 4096;

export const ROUTE_IDS = [
  'chat.everyday',
  'chat.sitting',
  'chat.sensitive',
  'chat.rehearsal',
  'chat.vision',
  'safety.classify',
  'extract.notes',
  'letter.sunday',
  'proactive.draft',
  'errand.research',
  'describe.preset',
  'dev.local',
] as const;
export type RouteName = (typeof ROUTE_IDS)[number];

export const ROUTES = {
  'chat.everyday': {
    chain: [relay('claude-haiku'), relay('claude-sonnet')],
    effort: 'low',
    maxOut: 2048,
    escalateOn: ['refusal', 'sensitivity:health'],
    degrade: 'letter-later',
    bodyCapKb: TEXT_CAP_KB,
  },
  'chat.sitting': {
    chain: [relay('claude-sonnet'), relay('claude-haiku')],
    maxOut: 2048,
    degrade: 'letter-later',
    warmupSonnetTurns: 15,
    bodyCapKb: TEXT_CAP_KB,
  },
  'chat.sensitive': {
    chain: [relay('claude-sonnet'), relay('claude-haiku')],
    maxOut: 2048,
    degrade: 'crisis-lines-authored',
    bucket: 'safety',
    allTiers: true,
    bodyCapKb: TEXT_CAP_KB,
  },
  'chat.rehearsal': {
    chain: [relay('claude-sonnet'), relay('claude-haiku')],
    maxOut: 2048,
    degrade: 'letter-later',
    bodyCapKb: TEXT_CAP_KB,
  },
  'chat.vision': {
    chain: [relay('claude-haiku'), relay('claude-sonnet')],
    maxOut: 2048,
    needs: ['input.image'],
    degrade: 'letter-later',
    bodyCapKb: IMAGE_CAP_KB,
  },
  'safety.classify': {
    chain: [relay('claude-haiku')],
    maxOut: 256,
    output: 'json',
    bucket: 'safety',
    internal: true,
    degrade: 'none',
    bodyCapKb: TEXT_CAP_KB,
  },
  'extract.notes': {
    chain: [relay('claude-haiku')],
    maxOut: 1024,
    output: 'json',
    background: true,
    shedAt: 'R70',
    degrade: 'defer',
    bodyCapKb: TEXT_CAP_KB,
  },
  'letter.sunday': {
    chain: [relay('claude-sonnet'), relay('claude-haiku')],
    maxOut: 2048,
    background: true,
    shedAt: 'L1|R70',
    degrade: 'defer',
    bodyCapKb: TEXT_CAP_KB,
  },
  'proactive.draft': {
    chain: [relay('claude-haiku')],
    maxOut: 512,
    output: 'json',
    background: true,
    shedAt: 'L1|R70',
    degrade: 'defer',
    bodyCapKb: TEXT_CAP_KB,
  },
  'errand.research': {
    chain: [relay('claude-sonnet')],
    maxOut: 2048,
    needs: ['tools.serverTools.web_search'],
    jitConsent: 'ai.cloud.websearch',
    degrade: 'letter-later',
    bodyCapKb: TEXT_CAP_KB,
  },
  'describe.preset': {
    chain: [relay('claude-haiku')],
    maxOut: 512,
    output: 'json',
    degrade: 'none',
    bodyCapKb: TEXT_CAP_KB,
  },
  'dev.local': {
    chain: [relay('ollama-local'), relay('fixture')],
    maxOut: 2048,
    degrade: 'letter-later',
    devOnly: true,
    bodyCapKb: IMAGE_CAP_KB,
  },
} as const satisfies Record<RouteName, RouteSpec>;

/** How the relay serves chains. 'prod' is the only mode a production Worker or build accepts. */
export type ChainMode = 'prod' | 'dev' | 'fixture';

const DEV_CHAIN: readonly ChainEntry[] = ROUTES['dev.local'].chain;
const FIXTURE_CHAIN: readonly ChainEntry[] = [relay('fixture')];

export function isRouteName(id: string): id is RouteName {
  return Object.hasOwn(ROUTES, id);
}

/**
 * The chain a route uses under a mode. In 'dev' every non-internal route runs on the local model, then
 * the fixture provider; in 'fixture' everything is the fixture provider. Returns [] for a devOnly route
 * in 'prod' (the relay rejects the request as InvalidRequest).
 * @complexity time O(1) space O(1)
 */
export function effectiveChain(route: RouteName, mode: ChainMode): readonly ChainEntry[] {
  const spec: RouteSpec = ROUTES[route];
  if (mode === 'fixture') return FIXTURE_CHAIN;
  if (mode === 'dev') return spec.internal === true ? FIXTURE_CHAIN : DEV_CHAIN;
  return spec.devOnly === true ? [] : spec.chain;
}

/** Narrow a parsed RouteId to a known route name. */
export function routeName(id: RouteId): RouteName | undefined {
  return isRouteName(id) ? id : undefined;
}
