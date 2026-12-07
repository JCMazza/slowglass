# Architecture decision records

MADR 4.0 minimal: Context and Problem Statement, Considered Options, Decision Outcome with Consequences and **Confirmation** (the check that enforces it). ADRs 0001–0012 are O-owned and frozen (ADR-0001). A new ADR is needed for a library choice, a port change, a budget exception or a constitution change (SPEC-PROCESS §13). Spike results are appended to the ADR they inform.

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-ownership-and-frozen-interfaces.md) | Exclusive path ownership and frozen interfaces | accepted |
| [0002](0002-local-first-data-ownership.md) | Local-first data ownership; stateless relay; consent keyed to data recipient | accepted |
| [0003](0003-history-and-thinking-policy.md) | Conversation history and thinking-block policy | accepted (1 UNVERIFIED) |
| [0004](0004-memory-as-data.md) | Memory is data in the user turn, never instructions | accepted |
| [0005](0005-on-device-migrations.md) | Forward-only, OTA-safe on-device migrations | accepted |
| [0006](0006-secrets-handling.md) | Secrets set by the founder; agents never touch keys | accepted |
| [0007](0007-errors-as-values.md) | Errors are values, with one taxonomy | accepted |
| [0008](0008-module-boundaries.md) | Module boundaries enforced by tools | accepted |
| [0009](0009-sqlite-driver-openssl-refdevice.md) | expo-sqlite + SQLCipher, Android OpenSSL risk, RefDevice-A | accepted; OpenSSL risk pending founder |
| [0010](0010-model-port-and-eval-gated-swaps.md) | One model port, generated adapter manifest, eval-gated swaps | accepted |
| [0011](0011-relay-admission-leases-grace-crisis.md) | Relay on Workers: admission, leases, grace, crisis exemption, RevenueCat key scopes | accepted; numbers pending founder |
| [0012](0012-skia-rig-replaces-rive.md) | Skia + Reanimated cutout rig replaces Rive | accepted; spike 5 deferred |
| 0013 | Guard engine in-repo TypeScript, no guardrail framework (SPEC-023) | reserved, W3 to write |
| [0014](0014-ollama-dev-default-and-zero-spend.md) | Local Ollama dev brain; zero spend until "ready" | accepted |

**Numbering note.** This list follows 06 §11.5, which is the M0 brief. SPEC-PROCESS §13 lists an older plan (0007 errors, 0008 boundaries, 0009 RefDevice-A, 0010 storage driver, 0011 relay on Workers, 0012 rig). Its storage driver and RefDevice-A topics are in ADR-0009 here, and "relay on Workers" is in ADR-0011. The privacy spec cites "ADR-0009 consent keyed to data recipient"; that decision is recorded in ADR-0002. O should update both references.
