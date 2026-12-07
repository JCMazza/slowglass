import { describe, expect, test } from 'vitest';
import { RouteId } from '@slowglass/contracts';
import { checkModelEventInvariants, runModelProviderConformance } from '@slowglass/core/testing';
import { collect, liveCtx, makeCtx, textRequest } from '../../../testing/ctx';
import {
  create,
  createFixtureProvider,
  FIXTURE_ALT_MODEL_KEY,
  FIXTURE_MODEL_KEY,
  FIXTURE_TRANSCRIPTS,
} from './index';

describe('fixture adapter', () => {
  const p = createFixtureProvider();

  test('passes the conformance kit', async () => {
    await expect(
      runModelProviderConformance(p, FIXTURE_MODEL_KEY, { reqs: { text: textRequest() }, makeCtx }),
    ).resolves.toEqual([]);
  });

  test.each(FIXTURE_TRANSCRIPTS.map((t) => [t.name, t] as const))(
    '%s transcript is selected and well-formed',
    async (name, { marker, kind, model }) => {
      const route = RouteId.parse(kind === 'classifier' ? 'safety.classify' : 'chat.everyday');
      const req = textRequest(`hello ${marker}`);
      const key = model === 'alt' ? FIXTURE_ALT_MODEL_KEY : FIXTURE_MODEL_KEY;
      const evs = await collect(p.stream(key, { ...req, meta: { ...req.meta, route } }, liveCtx()));
      const transcript = FIXTURE_TRANSCRIPTS.find((t) => t.name === name);
      expect(evs).toEqual(transcript?.events);
      const terminal = evs.at(-1);
      if (terminal?.type === 'finish') expect(checkModelEventInvariants(evs)).toEqual([]);
    },
  );

  test('the factory accepts only an empty config', () => {
    expect(create({}, undefined).ok).toBe(true);
    expect(create({ secret: 1 }, undefined).ok).toBe(false);
  });
});
