import { describe, expect, test } from 'vitest';
import { checkModelEventInvariants, runModelProviderConformance } from '@slowglass/core/testing';
import { collect, liveCtx, makeCtx, textRequest } from '../../../testing/ctx';
import { create, createFixtureProvider, FIXTURE_MODEL_KEY, FIXTURE_TRANSCRIPTS } from './index';

describe('fixture adapter', () => {
  const p = createFixtureProvider();

  test('passes the conformance kit', async () => {
    await expect(
      runModelProviderConformance(p, FIXTURE_MODEL_KEY, { reqs: { text: textRequest() }, makeCtx }),
    ).resolves.toEqual([]);
  });

  test.each(FIXTURE_TRANSCRIPTS.map((t) => [t.name, t.marker] as const))(
    '%s transcript is selected and well-formed',
    async (_name, marker) => {
      const evs = await collect(p.stream(FIXTURE_MODEL_KEY, textRequest(`hello ${marker}`), liveCtx()));
      const transcript = FIXTURE_TRANSCRIPTS.find((t) => t.marker === marker);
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
