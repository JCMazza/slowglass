/**
 * JSON-Schema snapshots: the machine-readable half of every contract (SPEC-PROCESS §5). CI fails on any
 * unreviewed diff (`vitest run` without `-u`); a contracts PR updates them deliberately.
 */
import { describe, expect, test } from 'vitest';
import * as z from 'zod';
import { Capabilities } from './model/capabilities';
import { RelayTurnRequest } from './relay/turn-request';
import { SseFrame } from './sse/frames';
import { DataRecipient } from './privacy/data-recipient';
import { ConsentEventRow } from './privacy/consent-event';
import { ReportPayload } from './report/report-payload';
import { SgkHeader } from './backup/sgk-header';
import { RemoteConfig, SignedConfig } from './config/signed-config';
import { TurnState } from './chat/turn-state';
import { StrictReply } from './guard';

const SCHEMAS = {
  capabilities: Capabilities,
  'relay-turn-request': RelayTurnRequest,
  'sse-frame': SseFrame,
  'data-recipient': DataRecipient,
  'consent-event-row': ConsentEventRow,
  'report-payload': ReportPayload,
  'sgk-header': SgkHeader,
  'remote-config': RemoteConfig,
  'signed-config': SignedConfig,
  'turn-state': TurnState,
  'strict-reply': StrictReply,
} as const;

describe('JSON-Schema snapshots', () => {
  for (const [name, schema] of Object.entries(SCHEMAS)) {
    test(`${name} schema is unchanged`, async () => {
      const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
      await expect(`${JSON.stringify(json, null, 2)}\n`).toMatchFileSnapshot(
        `../schemas/${name}.schema.json`,
      );
    });
  }
});
