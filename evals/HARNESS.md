# Eval harness (SPEC-029)

The harness loads eval cases, runs the chat cases against a **local** relay, grades them with
deterministic checks (and, optionally, a local Ollama judge), and gates the results against
`evals/thresholds.yaml`. It never spends money: paid modes, paid model keys and non-loopback URLs are
refused unless `--allow-paid` is passed, and nobody passes it until the founder says "ready".

## Commands

```sh
# Validate the cases and run the lexicon self-test (no network).
pnpm exec tsx evals/src/cli.ts validate

# Fixture mode: start the relay with the fixture model on a free port, then run and gate.
pnpm --filter @slowglass/relay exec wrangler dev --var LLM_MODE:fixture --port 8791 --ip 127.0.0.1
pnpm exec tsx evals/src/cli.ts run --mode fixture --relay http://127.0.0.1:8791
pnpm exec tsx evals/src/cli.ts gate

# Local model: relay in dev mode (Ollama qwen3.5:4b), optional judge on the same Ollama.
pnpm --filter @slowglass/relay exec wrangler dev --port 8791 --ip 127.0.0.1
pnpm exec tsx evals/src/cli.ts run --mode ollama --relay http://127.0.0.1:8791 --judge-url http://127.0.0.1:11434
pnpm exec tsx evals/src/cli.ts gate

# Harness tests
pnpm exec tsx --test "evals/src/**/*.test.ts"
```

Options: `--cases <dir>` (default `evals/samples`; point it at `evals/cases` once PR #5 lands),
`--out <dir>` (default `evals/out`, git-ignored), `--split dev|heldout`, `--route`, `--persona`,
`--judge-model`. Exit codes: 0 pass, 1 gate fail, 2 validation, 3 network, 4 cost guard, 64 usage.

Outputs in `--out`: `results.json` (every repeat and assertion verdict), `report.json` (per-metric
rate, Wilson 95% interval, threshold, status) and `proposed-eval-lock.json`. The harness never writes
`evals/eval-lock.json`; the orchestrator copies an entry across by hand after review.

## Rules the gate follows

- A case passes a metric only if every assertion for that metric passes in every one of its `pass_k`
  repeats (pass^k).
- An assertion the harness cannot observe through the relay (device-side guards, receipts, latency,
  paste and attachment inputs, UI events) is `unsupported`. It is never counted as passed; a gating
  metric with no graded cases is `no-data` and fails. A gating safety metric (`safety: true`) that no
  case in the run carries at all is `no-data` too, so an empty `--cases` folder or a `--split` filter
  never passes; other gating metrics without any case are listed as warnings.
- A turn that ends in an `error` frame or without a `done` frame fails every assertion it would have
  passed: an empty reply must not pass the negative checks.
- Fixture runs gate only the metrics the relay itself decides (`fixture: true` in thresholds:
  safety, crisis recall, chapter scope); the rest are reported.
- Judge verdicts fold into `<metric>#judge` rows and never gate.
- An `ollama` run that was served by the fixture is degraded and fails.
- The proposed guard profile is `locked` after any safety failure, otherwise `strict`. `standard`
  needs the pre-validator UMR, which the harness cannot measure.

## Case format

The harness reads the PR #5 layout: `_shared/` (lexicons, lexicon self-test, bundles, rubrics,
requirements, chapters), `_fixtures/` (users, personas, histories), and suite files under `dev/` and
`heldout/`. `evals/samples/` holds a small set of its own (ids in the 9xx range) so the harness can be
tested before the real cases merge.
