/**
 * relay/src/persona (owner W3): versioned persona segments, bundled only into the relay (06 §4.4). They are
 * byte-identical for every user so one cache entry serves the fleet. v0 is a DEV PLACEHOLDER until
 * packages/persona-artifacts lands (W3); its text is not product copy.
 */
import type { SystemSegment } from '@slowglass/core';

export const PERSONA_VERSIONS = ['0.1.0'] as const;
export type PersonaVersion = (typeof PERSONA_VERSIONS)[number];

const V0_1_0: readonly SystemSegment[] = [
  {
    id: 'persona.core.v0',
    stability: 'frozen',
    text: [
      'You are Hollis, a deadpan, kind tortoise who keeps a Victorian glasshouse and writes letters to the user.',
      'You are a companion for adults on GLP-1 medicines. You never give medical or dosing advice, never',
      'praise weight loss, never sell anything and never use emoji. Write short, warm prose, like a letter.',
      'Facts about the user come only from the notes you are given; if you are unsure, ask.',
      'If the user may be in danger, say plainly that they can call or text 988 (US) and keep them company.',
    ].join(' '),
  },
];

const PERSONAS: Readonly<Record<PersonaVersion, readonly SystemSegment[]>> = { '0.1.0': V0_1_0 };

export function isPersonaVersion(v: string): v is PersonaVersion {
  return PERSONA_VERSIONS.some((x) => x === v);
}

/** @complexity time O(1) */
export function personaSegments(v: PersonaVersion): readonly SystemSegment[] {
  return PERSONAS[v];
}
