# ADR-0002: Local-first data ownership; the relay is stateless

- Status: accepted (M0, 2026-12-07)
- Deciders: founder (plan amendment A1), O
- Related: constitution C1, 06 §0 and §3, privacy spec (SPEC-014) §6

## Context and Problem Statement

The original plan kept memories, transcripts and health logs in Supabase Postgres behind accounts. The founder ruled out accounts and server-side user data: user data must live on the phone. Hollis must not get dumber because of it, and every byte that does leave the device must be disclosed and consented to.

## Considered Options

1. A server database with end-to-end encryption and accounts.
2. A server database without accounts (anonymous IDs), with content stored server-side.
3. **All user data on the device in an encrypted database; one stateless relay that stores no content; user-owned E2E backups.**

## Decision Outcome

Chosen option 3.

- The phone owns the ledger, Field Notes, transcripts, embeddings, consent ledger and audit log in SQLCipher (ADR-0009).
- The relay (a Cloudflare Worker) authenticates the install, meters cost, injects the persona prefix and normalizes streams. Its only state is counters and key hashes in Durable Objects. It never stores prompts, outputs, memories or health data.
- Each feature's placement is argued in the parity table (06 §3). A gap is closed or recorded as "worse, accepted" with the founder's sign-off.
- **Consent is keyed to the data recipient.** Every off-device flow names a `DataRecipient`, a consent purpose and a retention. Adding a provider or changing retention forces re-consent, and a fallback never reaches an unconsented recipient (privacy spec §6, 06 §4.7). The privacy spec's pending "ADR-0009 consent keyed to data recipient" is recorded here instead, because ADR-0009 is the storage driver.
- Backups are user-owned: the Keepsake `.sgk` file, opt-in Android Auto Backup (E2E) and the Spare Key.

### Consequences

- Good: no account system, no server breach surface for content, and offline features by default.
- Good: the store privacy labels are simpler and honest.
- Bad: no server backups or point-in-time restore. Restore on a new phone depends on the Keepsake, the Spare Key or key escrow (parity table, "worse, accepted").
- Bad: cross-device sync is out of v1.

### Confirmation

- The semgrep rule `sg-mobile-no-provider-host` keeps provider hosts and API-key headers out of the app.
- The relay has no D1 or KV binding (`relay/wrangler.jsonc`, built by `wrangler deploy --dry-run` in CI).
- W6 adds the privacy canary (no content in relay logs or Sentry) and the deletion-coverage tests.
