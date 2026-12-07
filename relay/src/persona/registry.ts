/**
 * The persona version registry. Versions: 0.2.0 is the A12 general-audience STUB (W3-S1). 0.1.0 (the M0
 * GLP-1-audience placeholder) is retired: a device sending it gets 400 `personaVersion`.
 */
import type { SystemSegment } from '@slowglass/core';
import type { PersonaArtifact } from './artifact';
import { PERSONA_0_2_0 } from './v0-2-0';

const ARTIFACTS = new Map<string, PersonaArtifact>([[PERSONA_0_2_0.version, PERSONA_0_2_0]]);

/** The version new clients send. */
export const CURRENT_PERSONA_VERSION = PERSONA_0_2_0.version;

/** @complexity time O(1) */
export function isPersonaVersion(v: string): boolean {
  return ARTIFACTS.has(v);
}

/** @complexity time O(1) */
export function personaArtifact(v: string): PersonaArtifact | undefined {
  return ARTIFACTS.get(v);
}

/** Frozen segments for a version; empty for an unknown one (the route rejects it before this). */
export function personaSegments(v: string): readonly SystemSegment[] {
  return ARTIFACTS.get(v)?.segments ?? [];
}
