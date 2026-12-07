/**
 * In-memory stand-ins for the InstallDO calls of /v1/turn (test-only: lives under testing/). They always
 * admit and claim, and record what was settled, for tests that inject their own dependencies.
 */
import type {
  AdmitRequest,
  AdmitResult,
  ClaimRequest,
  ClaimResult,
  SettleRequest,
  SettleResult,
} from '../admission/index';

type Admitted = Extract<AdmitResult, { ok: true }>;

const admitted = (over: Partial<Admitted> = {}): Admitted => ({
  ok: true,
  seq: 1,
  tier: 'probation',
  crisisUntil: 0,
  windDown: false,
  safety: 'ok',
  holdMicros: 50,
  rowsWritten: 1,
  ...over,
});

export interface FakeInstall {
  readonly admit: (name: string, req: AdmitRequest) => Promise<AdmitResult>;
  readonly claim: (name: string, req: ClaimRequest) => Promise<ClaimResult>;
  readonly settle: (name: string, req: SettleRequest) => Promise<SettleResult>;
  /** Every settlement, in call order. */
  readonly settled: SettleRequest[];
}

export function fakeInstall(over: Partial<Admitted> = {}): FakeInstall {
  const settled: SettleRequest[] = [];
  return {
    settled,
    admit: async () => admitted(over),
    claim: async () => ({ ok: true, seq: 2, holdMicros: 50, crisisUntil: 0, rowsWritten: 1 }),
    settle: async (_name, req) => {
      settled.push(req);
      return { applied: true, rowsWritten: 1 };
    },
  };
}
