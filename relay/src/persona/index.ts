/**
 * relay/src/persona (owner W3): versioned persona artifacts, bundled only into the relay (06 §4.4) and
 * selected by the `personaVersion` the device sends, plus the prompt-cache layout that places them. Segments
 * are byte-identical for every user so one cache entry serves the fleet, and the device can never supply
 * system text (06 §4.2).
 */
export type { PersonaArtifact } from './artifact';
export { CURRENT_PERSONA_VERSION, isPersonaVersion, personaArtifact, personaSegments } from './registry';
export {
  buildModelRequest,
  userBlockSegment,
  USER_BLOCK_CLOSE,
  USER_BLOCK_OPEN,
  type LayoutInput,
} from './layout';
