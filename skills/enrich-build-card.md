# Skill: Enrich a Brief / Partial Build Card to Full Guide

Use this playbook to upgrade cards listed in `public/data/incomplete_queue.json` from `brief` or `partial` to `full` (all 5 `deepGuide` sections populated).

## Target Selection
1. Read `public/data/incomplete_queue.json`.
2. Pick **one** card (`file` points directly to `data/packs/<packId>/builds/<build-id>.json`).
3. Do **not** modify trap cards (`kind: "trap"` — they are intentionally excluded from the queue).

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
- Run `npm run verify` — confirm:
  - `SYNC OK` with `0` missing entities/tokens;
  - `fullCount` incremented by `+1` and `incomplete_queue.json` shrunk by `-1`;
  - Vitest + `vue-tsc` + `vite build` all green.
- Commit only the updated card file (`data/packs/<packId>/builds/<build-id>.json`) and regenerated `public/data/*.json` if tracked.
