# Skill: Enrich a Brief / Partial Build Card to Full Guide

Use this playbook to upgrade cards listed in `public/data/incomplete_queue.json` from `brief` or `partial` to `full` (all 5 `deepGuide` sections populated).

## Target Selection
1. Read `public/data/incomplete_queue.json`.
2. Pick **one** card, or two if the user asked for both (`file` points directly to `data/packs/<packId>/builds/<build-id>.json`).
3. Do **not** modify trap cards (`kind: "trap"` — they are intentionally excluded from the queue).

## Live Check (Required Before Filling `deepGuide`)
1. **`poe.ninja` ladder** (browser, at least 2.5 s between requests; filter rules are in [discover-builds.md](discover-builds.md), Pass 2, step 7):
   - Use `class=<Ascendancy>` and check the **combo** (`items=A,B`, `allskills=A,B`), not one item.
   - Run a control query with a made-up name: it must return the unfiltered count, which shows what an ignored filter looks like.
   - Open 2–3 characters and confirm they really play this combo. Write the count, denominator and date into `statusNote`, and the real URLs into `referenceLinks`.
2. **Trade2** for the key uniques: `poe2 trade picks --unique "<Name>" --json`. Mandatory for `No longer obtainable` or `0 ex` in the cache. Cached prices can be far off (`The Flame of Hope`: 15 ex cached, about 110 ex live on 2026-12-27). Next to any specific lot give `account_name` and price.
3. **Expensive items:** compare every item above the budget cap with a good rare in the same slot ([discover-builds.md](discover-builds.md), Pass 3, step 4). In `gear`, the rare goes into `choice` and the expensive item into `alt` with the loss in `notes`, unless the build stops working without it.
4. If a check is impossible, write `not verified`. If the facts contradict the card, fix the card and tell the user.

## Required `deepGuide` Sections (All 5 Needed for `detailLevel: "full"`)
1. **`skills`** — array of `{ name, role, meta, coreGems[], altGems[], notes }`
   - Every gem/support name must exist in `poe2.sqlite` (`gems`) or `data/entity_overrides.json`.
   - Double-check skill/support compatibility in `poe2.sqlite` or `poe2 wiki supports "<Skill>"` before recommending a link!
2. **`gear`** — array of `{ slot, tier, choice, alt, notes }`
   - Mention hard constraints (Spirit, attributes, resists, weapon restrictions, corrupted sockets, rune-only slots like `Runeseeker's Call`).
3. **`treeStages`** — array of `{ stage, goal, nodes: [{ name, distance, note }] }`
   - Follow [add-passive-tree-pob.md](add-passive-tree-pob.md) for real `d=N` distances and Anoints.
4. **`progression`** — array of `{ tier, items, result }`
   - Concrete milestones (e.g., leveling → map entry → mid → endgame). Do not invent DPS or fake prices; mark unverified targets clearly.
5. **`dontTake`** — array of plain strings (with optional `[[Entity]]` tokens)
   - Keystones, uniques, supports, or patch `1.0.0–1.0.1` traps that actively break the build.

## Formatting & Validation Rules
- Wrap entity names in `[[Entity Name]]` (strictly English) so hover tooltips attach cleanly.
- Inline `<b>`, `<i>`, `<code>`, `**bold**`, and `` `code` `` are rendered safely by `RichText.vue` (no `v-html`).
- Check `data/entity_overrides.json` for patch-drift items (`Astral Projection`, `Atziri's Allure`, `Rakiata's Flow`, `Mórrigan's Insight`).
- Review `secondaryCategories` against the enriched `skills`/`gear`/`mechanics` (unique canonical categories excluding `"trap"` and the primary `category`; omit on `kind: "trap"` cards).
- Re-score `profile` (`dmg/surv/clear/boss/budget/novelty`) using the **Unified Qualitative Rating Rubric** in [../SKILL.md](../SKILL.md) (all 6 axes on the same working starter version without chase luxuries; unlock `5` only with live ladder / PoB2 proof).
- Run `npm run verify` — confirm:
  - `SYNC OK` with `0` missing entities/tokens;
  - `fullCount` incremented by `+1` and `incomplete_queue.json` shrunk by `-1` (per card);
  - Vitest + `vue-tsc` + `vite build` all green.
- Commit only the updated card file (`data/packs/<packId>/builds/<build-id>.json`) and regenerated `public/data/*.json` if tracked.
