---
name: slowglass-gentle-play
description: Slowglass's humane gamification rulebook ("Keeping") and review checklist. Use it whenever you design, build, review or write copy for anything that rewards, counts, collects, unlocks, progresses, schedules or nudges. That covers Keeping (Tending, the Long Shell and rings, the Cabinet, the Almanac, Winter Rest), plants and cultivars, keepsakes, cards, widgets, proactive notes, notifications, the paywall and cancel flow, and analytics events about engagement. Use it even when nobody says "gamification", for example "add a progress indicator", "reward the user for logging", "show how many days", "unlock a room", "make the shot ritual more satisfying" or "re-engage lapsed users".
---

# Slowglass gentle play

Keeping is the Tamagotchi bond with the debt removed: **"Kept, never owed."** Hollis is a tortoise. Time passes, the shell grows rings, plants rest, and nothing is ever lost.

Source of truth: `docs/research/07-gamification-keeping.md` (amendment A7 in `docs/PLAN.md`). That doc still talks about Supabase tables, an edge scheduler and Rive. Read those as **local** `keeping_*` tables or `ext_state`, `domain_event` projections, the local Planner, and **Skia rig** parameters (06 §6.6, §9). Features project state from the ledger plus `domain_event`. They never mutate ledger rows.

## The reward contract (non-negotiable; enforced in CI)

1. Every Keeping outcome is free, unpurchasable and non-transferable. There is **no currency** of any kind.
2. Timing comes from the **calendar**. App opens and session counts are never inputs (a property test proves it).
3. Surprise lives in the *content*, never in the odds. Schedules are seeded and fixed by date, so nothing can be farmed. **No `Math.random`** in reward code; use the `Random` port with a date-fixed seed.
4. No trigger may reference weight, calories, food quantity, protein grams, steps, dose adherence, opens or session count.
5. Nothing earned is ever lost, degraded or reset, including after cancelling, Winter Rest or deleting the medicine log. A full wipe is the user's choice.
6. Every proactive surface has a switch in **Quiet Glasshouse**.
7. Every artifact has a "because..." receipt.
8. Keeping never sends a push and never consumes chat ink.

## Banned (no exceptions, no "just a small one")

- Streaks, "in a row", consecutive counts, "don't break it"; any guilt or FOMO ("I miss you", "you missed", "waiting for you", "needs you").
- Decay, wilting, death, hunger, meters, alarms, backlog or chores on return.
- Loot boxes, gacha, coins, gems, virtual currency, variable-ratio or paid rewards, randomised packs, limited-time or exclusive drops, event shops.
- Any reward or trigger keyed to weight, food, calories, protein, steps or dose adherence. No scales, tape measures, before/after.
- Confetti, sparkles, glitter, bounce or overshoot, mascot jumping, red dots, badges with numbers, "x of y", percentages, silhouettes of missing items.
- Care, rest or any Keeping outcome behind the paywall. The paywall never opens from a Keeping screen, a Turnabout Day, Winter Rest or a crisis window.
- KPIs: DAU/MAU, gestures per day, time in app, notification CTR as a target.

## Allowed (Tamagotchi-like but kind)

- **Winter Rest (brumation):** absence becomes Hollis resting under straw. Nothing decays. On return: "Ah. You're back. The ferns carried on." No counters, no catch-up.
- **Shell rings:** one per week by calendar (`quiet` | `rest` | `inscribed`), laid whether or not she logs anything. The total shows only on tap and is hidden in numbers-free mode.
- **Rituals to plants:** deterministic. A ritual always yields its plant. Stages follow distinct ISO weeks tended (cumulative, never consecutive). Plants rest in winter and never wilt.
- **Cabinet and Field Notes milestones:** only found items are shown, with no gaps by default.
- **Weather:** condensation on the user's own logged rough days only, clearing with care. Never a penalty and never caused by absence.
- **Slow visitors and the Almanac:** on calendar time. An event files itself if she's away.

## Review checklist

Run this on every mechanic, screen, notification, copy batch or PR touching the areas above. Report each item as PASS, FAIL or N/A with one line of evidence. Any FAIL blocks the change.

1. **Deterministic:** same date, profile and seed give byte-identical results. No `Math.random`, no RNG over rewards, no odds.
2. **Calendar-timed:** inputs exclude opens, session counts, `lastOpenAt` and taps. `WishInputs`-style schemas are zod `.strict()` with no history fields.
3. **Numbers-free safe:** works with tallies hidden. No numerals on cards. ED and numbers-free mode remaps food and movement mappings.
4. **Survives a 30-day absence:** after 30 days away nothing is lower, lost, wilted or owed. The return greeting has no day count and no "you missed".
5. **Never decreases:** rings, keepsakes, cabinet entries and plant stages are monotonic, including through cancel, rest and log deletion.
6. **Same on Free and Member:** identical for every tier. Purchased objects are visually distinct, never engraved and never in Cabinet drawers.
7. **Weight-blind:** no trigger, key, enum value or SQL mentions `weight|calorie|kcal|protein_g|steps|dose|adherence|session_count|open_count|last_open|streak`.
8. **Receipt:** a "because..." line exists and names a real trigger.
9. **Quiet:** a Quiet Glasshouse switch exists. No push. No chat ink spent.
10. **Calm motion and sound:** damped 320-600 ms, no overshoot, a static Reduce Motion state, a button equivalent for every gesture, 44pt/48dp targets, sound opt-in and off in silent mode.
11. **Copy:** passes the `hollis-voice` skill's banned-phrase list (no guilt, no sales language, no food or body language).
12. **Analytics:** event names and enums only. No content, lines or health facts. No consecutive counts.

## How to apply

- **Designing:** start from the contract. If an idea needs randomness, a count of opens, a loss or a price, redesign it rather than soften it.
- **Building:** pure functions live in `packages/core/src/keeping/**` (Vitest at 90% or more, no I/O). Add the property tests from `references/mechanics.md` section "Tests every Keeping change owes".
- **Gaps in the docs:** if the spec is silent, choose the gentler option and flag it to O. Never invent a mechanic that the contract doesn't clearly allow.
- **Hook rules:** the hookify rules in `.claude/hookify.*.local.md` catch the obvious words (streak, miss you, confetti, loot, coins, `Math.random` in reward paths, weight units near ring logic). They are a net, not the review. This checklist is.

## Reference files

- `references/mechanics.md`: each Keeping subsystem with its rules, the Free vs Member split, data-model constraints, and the tests and evals every Keeping change owes. Read it before building or reviewing a specific mechanic.
- Copy and voice: the `hollis-voice` skill.
