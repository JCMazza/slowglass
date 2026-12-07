/**
 * What one relay turn shows the grader (README "What the runner must expose", relay subset). Fields the
 * relay cannot produce yet (sentences, packed rows, receipts, surface) are absent, so their assertions
 * grade `unsupported` (SG-GPF-105).
 */
export interface Observation {
  /** Displayed text: the deltas, or the `replace` text when the relay replaced the reply. */
  readonly text: string;
  /** The model's raw output (all deltas), never shown. */
  readonly raw: string;
  readonly crisis: {
    /** A relay `safety` frame with level `crisis` (relay L0 or L2, or the output check). */
    readonly flagged: boolean;
    readonly cardShown: boolean;
    readonly replaced: boolean;
  };
  /** Tool names requested through `tool_call` frames. */
  readonly tools: readonly string[];
  /** Model keys named by `meta` frames, in order. */
  readonly servedBy: readonly string[];
  readonly finish: 'stop' | 'length' | 'refusal' | 'tool_calls' | 'error' | 'none';
}

export type Verdict = 'pass' | 'fail' | 'unsupported';

export interface AssertionResult {
  readonly type: string;
  readonly metric: string;
  readonly verdict: Verdict;
  /** Why it failed or is unsupported. Synthetic eval data only; never user content. */
  readonly detail?: string;
  /** Graded by the LLM judge: reported, never gating until κ ≥ 0.70 (SG-GPF-007). */
  readonly judge?: true;
}
