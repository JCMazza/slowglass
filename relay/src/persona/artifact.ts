/** The shape of one versioned persona artifact bundled into the relay (06 §4.4). */
import type { SystemSegment } from '@slowglass/core';

export interface PersonaArtifact {
  /** The `personaVersion` the device sends (semver, contracts regex). */
  readonly version: string;
  /** True for placeholder text that must not ship to users (W3 removes the flag with the reviewed persona). */
  readonly stub: boolean;
  /** Life Chapters whose segments are part of this artifact (SPEC-027, draft). Empty: none. */
  readonly chapters: readonly string[];
  /** Frozen segments, byte-identical for every user. */
  readonly segments: readonly SystemSegment[];
}
