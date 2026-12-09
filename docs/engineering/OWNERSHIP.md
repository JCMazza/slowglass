<!-- GENERATED FILE. Do not edit by hand. Source: scripts/ownership.ts. Regenerate with `pnpm gen`. -->

# Path ownership (generated)

Canonical tree: `docs/research/06-local-first-architecture.md` §11.1–11.3. Work only inside paths your
stream owns; frozen paths change only through O as a proposed diff.

- **O**: Orchestrator (frozen interfaces, root configs, generated files)
- **W1**: Design system, character, assets
- **W2**: Local data platform and memory
- **W3**: AI brain and relay generation path
- **W4**: Mobile app core
- **W5**: Money, limits, proactive
- **W6**: Quality, privacy compliance, release

| Path (glob)                                                                                                                                                                                        | Owner | Frozen |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------ |
| `packages/contracts/**`                                                                                                                                                                            | O     | yes    |
| `packages/core/src/result.ts`                                                                                                                                                                      | O     | yes    |
| `packages/core/src/errors/**`                                                                                                                                                                      | O     | yes    |
| `packages/core/src/ports/**`                                                                                                                                                                       | O     | yes    |
| `packages/core/src/testing/**`                                                                                                                                                                     | O     | yes    |
| `packages/core/src/validate.ts`                                                                                                                                                                    | O     | yes    |
| `**/adapters.manifest.ts`                                                                                                                                                                          | O     | yes    |
| `tooling/generated/**`                                                                                                                                                                             | O     | yes    |
| `{tsconfig.base.json,eslint.config.mjs,.dependency-cruiser.cjs,.prettierrc.json,.prettierignore,knip.json,turbo.json,pnpm-workspace.yaml,lefthook.yml,.npmrc,.nvmrc,.gitattributes,renovate.json}` | O     | yes    |
| `{pnpm-lock.yaml,**/package.json}`                                                                                                                                                                 | O     | yes    |
| `apps/mobile/{app.config.ts,plugins/**,src/composition/**,src/routes.ts,src/config/device-models.ts}`                                                                                              | O     | yes    |
| `eas.json`                                                                                                                                                                                         | O     | yes    |
| `relay/{wrangler.jsonc,src/index.ts,src/core/**,config/**}`                                                                                                                                        | O     | yes    |
| `evals/eval-lock.json`                                                                                                                                                                             | O     | yes    |
| `{.github/workflows/ci.yml,CLAUDE.md,specs/constitution.md,docs/adr/000*.md,docs/adr/001[0-2]*.md}`                                                                                                | O     | yes    |
| `scripts/{spec-lint,spec-trace,gen-adapters,gen-ownership,ownership,check-lint-fixtures}.ts`                                                                                                       | O     |        |
| `{scripts/lib/**,tooling/**}`                                                                                                                                                                      | O     |        |
| `{scripts/{merge-guard,ship}.ts,docs/engineering/**,docs/adr/**,osv-scanner.toml}`                                                                                                                 | O     |        |
| `packages/design-system/src/**`                                                                                                                                                                    | W1    |        |
| `packages/character/src/**`                                                                                                                                                                        | W1    |        |
| `{tools/rig-export/**,assets-src/**,design/**,docs/design/**}`                                                                                                                                     | W1    |        |
| `apps/mobile/assets/{fonts,rig,sounds,images}/**`                                                                                                                                                  | W1    |        |
| `apps/mobile/app/{(dev),(customize)}/**`                                                                                                                                                           | W1    |        |
| `packages/storage/src/**`                                                                                                                                                                          | W2    |        |
| `packages/memory/src/**`                                                                                                                                                                           | W2    |        |
| `packages/backup-core/src/**`                                                                                                                                                                      | W2    |        |
| `apps/mobile/modules/key-escrow/**`                                                                                                                                                                | W2    |        |
| `packages/companion-brain/src/**`                                                                                                                                                                  | W3    |        |
| `packages/persona-artifacts/src/**`                                                                                                                                                                | W3    |        |
| `packages/core/src/llm/**`                                                                                                                                                                         | W3    |        |
| `relay/src/routes/turn.ts`                                                                                                                                                                         | W3    |        |
| `relay/src/routes/embed.ts`                                                                                                                                                                        | W3    |        |
| `relay/src/{adapters,persona,retry,safety}/**`                                                                                                                                                     | W3    |        |
| `scripts/sync-anthropic-caps.ts`                                                                                                                                                                   | W3    |        |
| `apps/mobile/app/{_layout.tsx,(onboarding),(home),(chat),(notebook),(rituals),(errands),(settings)}/**`                                                                                            | W4    |        |
| `apps/mobile/src/shared/**`                                                                                                                                                                        | W4    |        |
| `relay/src/{admission,do}/**`                                                                                                                                                                      | W5    |        |
| `relay/src/routes/challenge.ts`                                                                                                                                                                    | W5    |        |
| `relay/src/routes/register.ts`                                                                                                                                                                     | W5    |        |
| `relay/src/routes/refresh.ts`                                                                                                                                                                      | W5    |        |
| `relay/src/routes/reports.ts`                                                                                                                                                                      | W5    |        |
| `relay/src/routes/tally.ts`                                                                                                                                                                        | W5    |        |
| `relay/src/routes/forget-device.ts`                                                                                                                                                                | W5    |        |
| `packages/core/src/proactive/**`                                                                                                                                                                   | W5    |        |
| `apps/mobile/app/(paywall)/**`                                                                                                                                                                     | W5    |        |
| `packages/privacy/src/**`                                                                                                                                                                          | W6    |        |
| `{evals/**,.maestro/**,privacy/**,apps/web/**,.semgrep/**,.gitleaks.toml,codemagic.yaml}`                                                                                                          | W6    |        |
| `.github/workflows/{e2e,nightly,release,security-nightly,post-push-audit}.yml`                                                                                                                     | W6    |        |
| `scripts/{store-check,so-align-check}.ts`                                                                                                                                                          | W6    |        |
| `{docs/release/**,docs/runbooks/**}`                                                                                                                                                               | W6    |        |
| `apps/mobile/src/features/chat/**`                                                                                                                                                                 | W4    |        |
| `apps/mobile/src/features/notebook/**`                                                                                                                                                             | W4    |        |
| `apps/mobile/src/features/rituals/**`                                                                                                                                                              | W4    |        |
| `apps/mobile/src/features/errands/**`                                                                                                                                                              | W4    |        |
| `apps/mobile/src/features/onboarding/**`                                                                                                                                                           | W4    |        |
| `apps/mobile/src/features/privacy/**`                                                                                                                                                              | W4    |        |
| `apps/mobile/src/features/settings/**`                                                                                                                                                             | W4    |        |
| `apps/mobile/src/features/safety/**`                                                                                                                                                               | W4    |        |
| `apps/mobile/src/features/home/**`                                                                                                                                                                 | W4    |        |
| `apps/mobile/src/features/sit/**`                                                                                                                                                                  | W4    |        |
| `apps/mobile/src/features/customization/**`                                                                                                                                                        | W1    |        |
| `apps/mobile/src/features/paywall/**`                                                                                                                                                              | W5    |        |
| `apps/mobile/src/features/proactive/**`                                                                                                                                                            | W5    |        |
| `apps/mobile/src/platform/sqlite/**`                                                                                                                                                               | W2    |        |
| `apps/mobile/src/platform/secure-store/**`                                                                                                                                                         | W2    |        |
| `apps/mobile/src/platform/key-escrow/**`                                                                                                                                                           | W2    |        |
| `apps/mobile/src/platform/embedder/**`                                                                                                                                                             | W2    |        |
| `apps/mobile/src/platform/backup-targets/**`                                                                                                                                                       | W2    |        |
| `apps/mobile/src/platform/models/**`                                                                                                                                                               | W3    |        |
| `apps/mobile/src/platform/notifications/**`                                                                                                                                                        | W5    |        |
| `apps/mobile/src/platform/background-task/**`                                                                                                                                                      | W5    |        |
| `apps/mobile/src/platform/widgets/**`                                                                                                                                                              | W5    |        |
| `apps/mobile/src/platform/attest/**`                                                                                                                                                               | W5    |        |
| `apps/mobile/src/platform/purchases/**`                                                                                                                                                            | W5    |        |
| `apps/mobile/src/platform/telemetry/**`                                                                                                                                                            | W6    |        |
