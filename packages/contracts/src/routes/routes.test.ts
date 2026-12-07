import { describe, expect, test } from 'vitest';
import {
  effectiveChain,
  isRouteName,
  MODEL_KEYS,
  ROUTE_IDS,
  ROUTES,
  type ChainMode,
  type RouteName,
  type RouteSpec,
} from './routes';

const MODES: readonly ChainMode[] = ['prod', 'dev', 'fixture'];
const chatRoutes = ROUTE_IDS.filter((r) => r.startsWith('chat.'));
const spec = (r: RouteName): RouteSpec => ROUTES[r];

describe('route table', () => {
  test('SG-MODEL-012 SPEC-003/P3 every chat.* route has a non-empty chain in every mode', () => {
    for (const r of chatRoutes) for (const m of MODES) expect(effectiveChain(r, m).length).toBeGreaterThan(0);
  });

  test('dev mode routes chat to the local Ollama model first, then the fixture provider', () => {
    for (const r of chatRoutes) {
      expect(effectiveChain(r, 'dev').map((e) => e.modelKey)).toEqual([
        MODEL_KEYS.ollamaLocal,
        MODEL_KEYS.fixture,
      ]);
    }
  });

  test('dev-only routes are never served in prod, and prod chains never name dev models', () => {
    expect(effectiveChain('dev.local', 'prod')).toEqual([]);
    for (const r of ROUTE_IDS) {
      const keys = effectiveChain(r, 'prod').map((e) => e.modelKey);
      expect(keys).not.toContain(MODEL_KEYS.ollamaLocal);
      expect(keys).not.toContain(MODEL_KEYS.fixture);
    }
  });

  test('chat.sensitive debits the safety bucket and is available in all tiers', () => {
    expect(spec('chat.sensitive')).toMatchObject({ bucket: 'safety', allTiers: true });
  });

  test('body caps: 4 MB where the route takes images, 256 KB otherwise', () => {
    expect(spec('chat.vision').bodyCapKb).toBe(4096);
    for (const r of ROUTE_IDS) {
      const s = spec(r);
      const takesImages = (s.needs ?? []).includes('input.image') || s.devOnly === true;
      expect(s.bodyCapKb).toBe(takesImages ? 4096 : 256);
    }
  });

  test('SG-MODEL-011 every chain entry has a locality, and v1 chains are relay-only', () => {
    for (const r of ROUTE_IDS) for (const e of spec(r).chain) expect(e.locality).toBe('relay');
  });

  test('isRouteName rejects unknown and prototype keys', () => {
    expect(isRouteName('chat.everyday')).toBe(true);
    expect(isRouteName('chat.classify')).toBe(false);
    expect(isRouteName('toString')).toBe(false);
  });
});
