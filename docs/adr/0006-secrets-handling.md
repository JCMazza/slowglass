# ADR-0006: Secrets are set by the founder; agents never touch keys

- Status: accepted (M0, 2026-12-07)
- Deciders: founder, O
- Related: `CLAUDE.md` ("Secrets"), `.claude/settings.json` deny rules, `relay/src/core/env.ts`, `relay/README.md`

## Context and Problem Statement

Agents write almost all the code and run most commands. A key pasted into a file, a log or a prompt is leaked for good. The relay needs real secrets in production (the HMAC key, the Anthropic key, RevenueCat keys), and local development needs to run with none.

## Considered Options

1. `.env` files read by scripts and agents.
2. A secrets manager service (paid, or another account).
3. **Platform secret stores set by the founder by hand (`wrangler secret put`, `eas env`); agents never read or write `.env*` or handle keys; dev runs on public, non-secret defaults.**

## Decision Outcome

Chosen option 3.

- Production secrets are set only by the founder: `wrangler secret put RELAY_HMAC_KEY`, `wrangler secret put ANTHROPIC_API_KEY`, and later the RevenueCat keys (ADR-0011). App-side values use `eas env`.
- Claude Code denies reads of `.env` and `.env.*`. `.gitignore` excludes `.env*` and `.dev.vars*`.
- Local dev needs no secret. The relay's dev HMAC key is a public constant accepted only when `ENVIRONMENT` is `dev`. The dev model is a local Ollama (ADR-0014) or fixture mode.
- A production Worker refuses to serve unless `LLM_MODE` is `prod` and `RELAY_HMAC_KEY` is set.
- No Admin API key ever goes in the Worker.

### Consequences

- Good: no secret ever passes through an agent's context.
- Bad: the founder must run a few commands before the first real deploy; they are listed in `relay/README.md` and `docs/FOUNDER-CHECKLIST.md`.

### Confirmation

- The CI `secrets` job runs gitleaks over the full history.
- Relay env-guard tests (`relay/src/core/core.test.ts`) prove production refuses fixture/dev modes and a missing HMAC key.
- The semgrep rule `sg-mobile-no-provider-host` blocks API-key headers in the app.
