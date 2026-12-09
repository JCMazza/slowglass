import { ProviderId } from '@slowglass/contracts';
import type { ModelStreamError, ProviderError } from '@slowglass/core';
import { FIXTURE_MODEL_KEY } from '@slowglass/core/testing';
import { endFor } from './outcome';

const provider = (code: ProviderError['code']): ModelStreamError => ({
  kind: 'provider',
  code,
  providerId: ProviderId.parse('fixture'),
  modelKey: FIXTURE_MODEL_KEY,
  afterFirstToken: false,
});

describe('endFor (SPEC-025 §6.2.1 subset)', () => {
  it('keeps the letter in the post on restart signals that survive the adapter restart (SG-RELAY-033)', () => {
    expect(endFor(provider('DuplicateTurn'))).toEqual({ to: 'waiting', why: 'service-busy' });
    expect(endFor(provider('LeaseExpired'))).toEqual({ to: 'waiting', why: 'service-busy' });
  });

  it('holds on quota and consent, fails on a bad request, cancels on cancel', () => {
    expect(endFor(provider('QuotaExhausted'))).toEqual({ to: 'held', why: 'quota' });
    expect(endFor({ kind: 'domain', code: 'AllowanceDeferred' })).toEqual({ to: 'held', why: 'quota' });
    expect(endFor({ kind: 'consent', code: 'ConsentMissing' })).toEqual({
      to: 'held',
      why: 'consent-needed',
    });
    expect(endFor(provider('InvalidRequest'))).toEqual({ to: 'failed' });
    expect(endFor({ kind: 'cancelled', reason: 'user' })).toEqual({ to: 'cancelled' });
  });
});
