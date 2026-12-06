import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { CONSENT_EVENT_DDL, ConsentEventRow } from './consent-event';
import { ConsentKey, consentKey, Purpose, PURPOSES } from './purpose';
import { DataRecipient } from './data-recipient';

const anthropic = {
  id: 'anthropic',
  legalName: 'Anthropic, PBC',
  role: 'processor',
  purposeText: "to write Hollis's replies",
  location: 'us',
  retentionDays: 30,
  flaggedRetentionDays: 730,
  trainsOnData: false,
  dpaInPlace: true,
  policyUrl: 'https://www.anthropic.com/legal/privacy',
};

describe('privacy contracts', () => {
  test.prop([fc.constantFrom(...PURPOSES), fc.option(fc.stringMatching(/^[a-z0-9-]{1,32}$/), { nil: null })])(
    'consentKey always produces a key the ConsentKey schema accepts',
    (purpose, recipient) => {
      const key = consentKey(purpose, recipient);
      expect(ConsentKey.safeParse(key).success).toBe(true);
      expect(key.endsWith(recipient === null ? ':-' : `:${recipient}`)).toBe(true);
    },
  );

  test.prop([fc.string()])('ConsentKey rejects strings without a known purpose', (s) => {
    const known = PURPOSES.some((p) => s.startsWith(`${p}:`));
    if (!known) expect(ConsentKey.safeParse(s).success).toBe(false);
  });

  test('ConsentKey treats the dots in a purpose literally', () => {
    expect(ConsentKey.safeParse('ai.cloud:anthropic').success).toBe(true);
    expect(ConsentKey.safeParse('aiXcloud:anthropic').success).toBe(false);
    expect(ConsentKey.safeParse('ai.cloud:Anthropic').success).toBe(false);
  });

  test('purposes match the privacy spec §6.1 list', () => {
    expect(Purpose.options).toHaveLength(11);
    expect(Purpose.options).toContain('ai.cloud.websearch');
  });

  test('a recipient that may train on data is rejected at parse time', () => {
    expect(DataRecipient.safeParse(anthropic).success).toBe(true);
    expect(DataRecipient.safeParse({ ...anthropic, trainsOnData: true }).success).toBe(false);
    expect(DataRecipient.safeParse({ ...anthropic, role: 'controller' }).success).toBe(false);
  });

  test('consent_event stores `at` as INTEGER epoch ms and is STRICT', () => {
    expect(CONSENT_EVENT_DDL).toMatch(/\bat INTEGER NOT NULL\b/);
    expect(CONSENT_EVENT_DDL).toMatch(/\) STRICT;/);
    expect(CONSENT_EVENT_DDL).toContain(
      'CREATE INDEX consent_latest ON consent_event(purpose, recipient_id, at DESC)',
    );
  });

  test('the consent_event row schema matches the DDL columns', () => {
    const columns = [...CONSENT_EVENT_DDL.matchAll(/^\s{2}([a-z_]+) (?:TEXT|INTEGER)/gm)].map((m) => m[1]);
    expect(columns.sort()).toEqual(Object.keys(ConsentEventRow.unwrap().shape).sort());
  });

  test('consent rows reject fractional or ISO timestamps', () => {
    const row = {
      id: '019aef3c-7a10-7cc2-9a3e-0b6c1d2e3f40',
      purpose: 'ai.cloud',
      recipient_id: 'anthropic',
      decision: 'granted',
      notice_version: 'a'.repeat(64),
      policy_version: '1.0.0',
      surface: 'onboarding',
      at: 1_765_000_000_000,
      locale: 'en-US',
    };
    expect(ConsentEventRow.safeParse(row).success).toBe(true);
    expect(ConsentEventRow.safeParse({ ...row, at: 1.5 }).success).toBe(false);
    expect(ConsentEventRow.safeParse({ ...row, at: '2026-12-06T00:00:00Z' }).success).toBe(false);
  });
});
