/**
 * Relay limit numbers (O-owned; 06 §5.3; SPEC-006). Every value here is config, in integer micro-dollars
 * and integer milliseconds.
 *
 * PROPOSED, PENDING FOUNDER APPROVAL (06 §12 item 4; SPEC-006 §7). The tier pools and the safety bucket are
 * the 06 §5.3 table; the rest are W5-S1b proposals. Nothing here is tuned on real traffic yet. Build #1
 * (closed test) runs every install on the probation tier.
 *
 * Rule these numbers must keep: a limit is never a block. An empty pool gives a soft landing at a turn
 * boundary with a retry time; crisis turns never read the normal pool (SG-LIMIT-014).
 */

const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

/** One cost-denominated pool: a continuous refill up to a burst cap; debt is allowed and repaid by refill. */
export interface PoolLimits {
  /** Burst cap. */
  readonly capMicros: number;
  /** Continuous refill per day. */
  readonly ratePerDayMicros: number;
}

export interface RelayLimits {
  /** PROPOSED: per-tier pools (06 §5.3 table). */
  readonly tiers: {
    readonly probation: PoolLimits;
    readonly free: PoolLimits;
    readonly member: PoolLimits;
  };
  /** PROPOSED: the safety bucket every tier has, for relay-evidenced crisis turns and the L2 classifier. */
  readonly safety: PoolLimits & { readonly maxTurnsPerDay: number };
  /** PROPOSED: turns a running session may still take once its pool is at or below zero (SG-LIMIT-005). */
  readonly graceTurns: number;
  /** A session ends after this much quiet (06 §5.3 vocabulary; the privacy spec's definition). */
  readonly sessionIdleMs: number;
  /**
   * PROPOSED: the least one served step costs its pool, whatever the model's price. It keeps the limiter
   * meaningful for unpriced models (local Ollama, fixture) and makes every replayed step cost something.
   */
  readonly minStepMicros: number;
  /** PROPOSED: the most one step may hold against the pool while it is in flight (06 `cfg.lease.capMicros`). */
  readonly stepHoldCapMicros: number;
  /** A hold nobody settled (the isolate died) stops counting after this long. */
  readonly holdTtlMs: number;
  /**
   * PROPOSED: the starting balance of an install the relay did not register warm: one that registered
   * past the per-IP window or the daily cap, or whose row was created by its first turn.
   */
  readonly coldStartMicros: number;
  readonly registration: {
    /** PROPOSED: the per-IP-hash window. */
    readonly windowMs: number;
    /** PROPOSED: registrations per IP hash per window that start with a full pool. Later ones start cold. */
    readonly warmPerWindow: number;
    /** PROPOSED: registrations per UTC day, all IPs, that start with a full pool (06 `PROBATION_REG_MAX`). */
    readonly warmPerDay: number;
  };
  readonly token: {
    /** Install-token lifetime (06 §5.1: 24 h). */
    readonly ttlMs: number;
    /** PROPOSED: how long after its expiry a genuine token may still be refreshed (SG-LIMIT-031). */
    readonly refreshWindowMs: number;
    /** Challenge lifetime (06 §5.1: 5 min). */
    readonly challengeTtlMs: number;
  };
  /**
   * Days of inactivity after which an InstallDO deletes itself (06 §5.7). Must equal
   * `relay.installRetentionDays` in privacy/inventory.yaml (store-check SG-POL-003).
   */
  readonly installRetentionDays: number;
  /** Relay crisis evidence keeps an install crisis-evidenced this long (06 §5.3 crisis rule 1). */
  readonly crisisTtlMs: number;
}

export const INSTALL_RETENTION_DAYS = 35;

export const RELAY_LIMITS: RelayLimits = {
  tiers: {
    probation: { capMicros: 30_000, ratePerDayMicros: 30_000 }, // PROPOSED $0.03 burst, $0.03/day
    free: { capMicros: 100_000, ratePerDayMicros: 100_000 }, // PROPOSED $0.10
    member: { capMicros: 300_000, ratePerDayMicros: 300_000 }, // PROPOSED $0.30
  },
  safety: { capMicros: 1_000_000, ratePerDayMicros: 1_000_000, maxTurnsPerDay: 200 }, // PROPOSED $1.00/day
  graceTurns: 8, // PROPOSED
  sessionIdleMs: 30 * 60_000,
  minStepMicros: 50, // PROPOSED $0.00005
  stepHoldCapMicros: 10_000, // PROPOSED $0.01
  holdTtlMs: 10 * 60_000,
  coldStartMicros: 3_000, // PROPOSED 10% of the probation cap
  registration: { windowMs: HOUR_MS, warmPerWindow: 5, warmPerDay: 2_000 }, // PROPOSED
  token: {
    ttlMs: DAY_MS,
    refreshWindowMs: INSTALL_RETENTION_DAYS * DAY_MS, // PROPOSED: as long as the install's row can exist
    challengeTtlMs: 5 * 60_000,
  },
  installRetentionDays: INSTALL_RETENTION_DAYS,
  crisisTtlMs: 72 * HOUR_MS,
};
