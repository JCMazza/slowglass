# Launch kit (drafts, 2026-12-09)

Status: **draft for the founder.** Nothing here has been published, posted, scheduled, sent or submitted. Every word goes through the `hollis-voice` rules and still needs a human read before it is used.

## Why this exists

Money comes after production on Google Play. A personal Play developer account cannot apply for production until a closed test has had **at least 12 testers opted in for 14 days in a row** (`docs/research/04-launch-readiness.md` §1). So recruiting testers is the critical path, and it can start **today**, before a build exists: people can join the tester Google Group now and tap the opt-in link the day the track goes live.

## Files

| File | What it is |
|---|---|
| [closed-test-recruiting.md](closed-test-recruiting.md) | Invite messages, sign-up checklist, the 14-day tester plan, the 3-question feedback form |
| [store-listing-play.md](store-listing-play.md) | Google Play listing: names, short and full description, bullets, Data safety answers, content rating, screenshot shot-list |
| [launch-content.md](launch-content.md) | Prompt 8 without paid tools: a reaction video, a faceless short, a 6-slide carousel, and a first-week post plan |
| [founder-actions.md](founder-actions.md) | One page: what only the founder can do, in order, with rough times |

## How it fits with earlier work

- **PR #6 (`ws/o-p1-positioning`, not merged yet)** has positioning v2, a two-store listing draft and a 7-day launch-hook test kit. This kit builds on it and does not replace it:
  - The Play listing here is narrowed to **what closed-test build #1 actually contains** (Door and price, age gate, AI notice, consent, naming, the personality reading, Meet Hollis, the price plate, letters in the Pane, the crisis card, the Notebook, Sit with Hollis). PR #6's version describes the full v1, including the Sunday Letter, the taste ritual and the GLP-1 chapter, which are not built yet.
  - The first-week post plan here runs the PR #6 hook test and tester recruiting in the same week, so the founder films once.
- **Pricing** follows `docs/research/pricing/DECISIONS.md`: $9.99 a month or $79.99 a year, a 7-day preview with no card, no lifetime plan. Build #1's price plate takes no payment ("payments open with the store release"), so testers are never charged.
- **Data safety** follows `privacy/inventory.yaml` and its generated `privacy/generated/store-answers.md`, checked against the code on main and the p7 branches.

## Rules every piece follows

- No exclamation marks, no emoji, no hype words ("best", "#1", "amazing").
- Never "AI friend", "partner", "always there for you", "never lonely". Hollis is company, and he is an AI; every listing, bio and caption says so plainly.
- No health claims. No "therapy", "anxiety", "mental-health support", "heal". No diet, weight, body or food imagery or words.
- No guilt mechanics: no streaks, "you missed", "miss you", "waiting".
- No sales pressure: no "free trial", "unlock", "premium", "limited", "last chance". It is a **7-day preview**.
- No faked testimonials. Reactions are real people reacting to real replies, and the maker says they are the maker.
- No paid tools (AppMonkey, Higgsfield, Buildercult and similar are out). Phone camera, emulator screen recordings, free editors, and approved Slowglass art only (`gouache-pipeline` skill). Never pass a mock-up off as the app.
- Crisis help is always free and works offline. Copy may say so; it is never a hook, a joke or a selling point in a video.
