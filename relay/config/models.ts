/**
 * Relay model allowlist (O-owned; edits gated by the eval lock, 06 §4.5): ModelKey → provider, provider
 * model id, capabilities, recipient, enabled. Device code never sees these ids.
 *
 * - Claude entries are built and contract-tested with fixtures but stay `enabled: false` until the founder
 *   says "ready" (zero spend). Their capability values are UNVERIFIED placeholders that
 *   scripts/sync-anthropic-caps.ts (W3) regenerates from the Models API.
 * - `ollama-local` is the default dev brain (founder override): qwen3.5:4b Q4 (3.3 GB) fits fully on the 8 GB RTX 4070
 *   with a 16k context. Model choice is config, UNVERIFIED on the founder's machine; swap freely in dev.
 */
import { MODEL_KEYS } from '@slowglass/contracts';
import { FIXTURE_ALT } from './chains';
import { DataRecipient, ProviderKind, type Capabilities } from '@slowglass/contracts';
import type { ProviderModel } from '@slowglass/core';

const ANTHROPIC = DataRecipient.parse({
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
});

const TEXT_BASE: Capabilities = {
  locality: 'relay',
  recipient: null,
  contextTokens: 16_384,
  maxOutputTokens: 2048,
  streaming: true,
  input: { image: false, pdf: false, audio: false },
  tools: false,
  structuredOutput: 'prompt-only',
  reasoning: { kind: 'none', levels: [], opaqueReplay: false },
  sampling: true,
  caching: { kind: 'none', minPrefixTokens: 0, ttls: [] },
  midConversationSystem: false,
  prefill: false,
  refusalSignal: 'none',
  serverSideFallback: false,
  foregroundOnly: false,
  backgroundEligible: true,
  tokenizer: { exact: false, charsPerToken: 4 },
};

const CLAUDE_BASE: Capabilities = {
  ...TEXT_BASE,
  recipient: ANTHROPIC,
  contextTokens: 200_000, // UNVERIFIED placeholder
  maxOutputTokens: 8192, // UNVERIFIED placeholder
  input: {
    image: { maxLongEdgePx: 1568, maxBytes: 3_750_000, maxPerRequest: 3, transport: 'base64' }, // UNVERIFIED
    pdf: false,
    audio: false,
  },
  tools: {
    parallel: true,
    strictSchemas: true,
    serverTools: ['web_search'],
    maxTools: 64,
    forcedChoice: false,
  },
  structuredOutput: 'native-schema',
  reasoning: {
    kind: 'adaptive-effort',
    levels: ['low', 'medium', 'high', 'xhigh', 'max'],
    opaqueReplay: true,
  },
  sampling: false, // temperature/top_p → 400 on 5.5 [V-skill]
  caching: { kind: 'explicit-breakpoints', minPrefixTokens: 512, ttls: ['5m', '1h'] },
  midConversationSystem: true,
  prefill: false,
  refusalSignal: 'stop_reason',
};

const anthropic = ProviderKind.parse('anthropic');

export const RELAY_MODELS: readonly ProviderModel[] = [
  {
    modelKey: MODEL_KEYS.claudeHaiku,
    provider: anthropic,
    providerModelId: 'claude-haiku-5-5',
    caps: { ...CLAUDE_BASE, serverSideFallback: false },
    enabled: false,
  },
  {
    modelKey: MODEL_KEYS.claudeSonnet,
    provider: anthropic,
    providerModelId: 'claude-sonnet-5-5',
    caps: { ...CLAUDE_BASE, serverSideFallback: 'default' },
    enabled: false,
  },
  {
    modelKey: MODEL_KEYS.ollamaLocal,
    provider: ProviderKind.parse('ollama'),
    providerModelId: 'qwen3.5:4b',
    caps: {
      ...TEXT_BASE,
      locality: 'self-hosted',
      tools: { parallel: false, strictSchemas: false, serverTools: [], maxTools: 16, forcedChoice: false },
      structuredOutput: 'native-schema',
    },
    enabled: true,
  },
  {
    modelKey: MODEL_KEYS.fixture,
    provider: ProviderKind.parse('fixture'),
    providerModelId: 'fixture-v0',
    caps: TEXT_BASE,
    enabled: true,
  },
  {
    // A second fixture model (W3-S2): the fallback entry of fixture-mode chains (config/chains.ts).
    modelKey: FIXTURE_ALT,
    provider: ProviderKind.parse('fixture'),
    providerModelId: 'fixture-alt-v0',
    caps: TEXT_BASE,
    enabled: true,
  },
];
