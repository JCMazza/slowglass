# Founder checklist

Everything here is either paid, needs your hands, or is a decision only you can make. Nothing is blocking development right now; the build runs free on the Android emulator with a local AI model.

## Free — whenever convenient
- [ ] **Blender:** open it and click "Start MCP Server" in the add-on panel when you want the art pipeline to render. If the add-on reports as outdated, run `uvx mcp-for-blender install-addon` first.
- [ ] **MCP sign-ins:** approve the `/mcp` OAuth prompts for Expo, Sentry and PostHog when we reach those features.
- [ ] **Name check:** run a USPTO trademark knockout search on "Slowglass" (alternates: Ringfold, Annulet) before spending anything on the brand.
- [ ] **Free accounts** (no card), when we wire those features: Expo, Cloudflare, Sentry, PostHog, RevenueCat.
- [ ] **Docker Desktop** (optional, free for personal use). Only needed if a test tool asks for it.

## Paid — only when you say "we're ready"
| Item | Cost | Why |
|---|---|---|
| Google Play developer account | $25 once | Closed testing (12 testers × 14 days) and launch |
| Apple Developer Program | $99/yr | iPhone builds, TestFlight, App Store |
| LLM API (Claude by default) | pay per use, ~$0.25–$2 per user-month on Haiku | Real chat quality and the final safety evals |
| Cloudflare Workers Paid (recommended at launch) | $5/mo | Removes the free tier's daily hard stop at 00:00 UTC (US evening), which would otherwise cut everyone off at once |
| Custom domain (recommended at launch) | ~$10/yr | Puts the relay behind the free firewall and gives real legal-page and support URLs |
| RevenueCat | free until $2.5k/month revenue, then 1% | Subscriptions. Alternative: build store billing ourselves at 0% |

## Decisions waiting for you (no rush; defaults are in the docs)
1. **Free-tier limits:** about 12 replies a day with a cap of 40, sessions never cut off mid-conversation (8-turn grace), and crisis conversations never limited.
2. **Restoring on a new phone:** if the automatic key-sync module isn't ready, v1 restores with a printed "Spare Key". OK?
3. **Developer accounts:** organization (free D-U-N-S number; avoids Google's 12-tester rule) or personal?
4. **Lawyer review before launch:** privacy policy draft (`docs/legal/privacy-policy-draft.md`) and the open counsel questions in `docs/research/06-local-first-architecture.md` §12.
5. **Product timing:** when the first Sunday Letter arrives, and quiet hours after a rough day.
