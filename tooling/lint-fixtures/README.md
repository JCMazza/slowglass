# M0 lint fixture

Mirrors the real tree so `eslint.config.mjs` is validated before it is frozen (STANDARDS §9.1).
Each file's first line declares the rules it must trigger (`// expect: rule, rule` or `// expect: none`).
`pnpm lint:fixtures` (scripts/check-lint-fixtures.ts) lints this folder with ignores off and fails on any mismatch.
The main `pnpm lint` ignores this folder.
