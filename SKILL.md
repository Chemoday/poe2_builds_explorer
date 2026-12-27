# PoE2 Build Atlas — Agent Skills

This directory (`my_tools/build_atlas/`) hosts the unified Vue 3 + Vite + TypeScript build atlas (`BuildPack v1`, one JSON file per build).

## Available Playbooks
- **[Discover New Builds (Multi-Pass)](skills/discover-builds.md)** — given a class/ascendancy and rough idea, run multi-pass discovery across `poe2.sqlite`, `patch_feed`, `builds.sqlite`, and `poe2scout` cache, audit traps, and add validated `BuildCard v1` JSON files.
- **[Add Passive Tree / PoB2 Export](skills/add-passive-tree-pob.md)** — how to compute a shortest-path passive skeleton (`poe2.sqlite` BFS), verify attribute/Spirit/resist budgets, generate a local PoB2 export (`data/pob/<id>.txt`), and attach real `poe.ninja` / `pob` `referenceLinks`.
- **[Enrich Brief / Partial Card](skills/enrich-build-card.md)** — how to pick a card from `public/data/incomplete_queue.json`, upgrade it from `brief`/`partial` to `full` (all 5 `deepGuide` sections), validate, and commit atomically.

## Golden Rules
1. **Default language:** UI labels & skill docs are **English**; all PoE2 entity names are strictly **English** (`lang="en"`). Preserve existing Russian prose when editing migrated cards unless asked to translate.
2. **Never fabricate URLs, DPS, or prices.** Only attach `poe.ninja` links extracted from `builds.sqlite` (or explicitly verified sources). Never invent a `poe.ninja` URL for a theory/sleeper build.
3. **One build per file.** Edit only `data/packs/<packId>/builds/<build-id>.json` for the target card — never rewrite unrelated cards.
4. **Always verify before finishing:** run `npm run verify` (`sync` + `vitest` + `vue-tsc` + `vite build`).
5. **Patch drift awareness:** check `data/entity_overrides.json` and `~/.cache/poe2brain/patch_feed/notes.sqlite` for `1.0.0–1.0.1` updates before trusting stale `poe2.sqlite` tooltip lines.
6. **Selective git commits only:** never run `git add -A`; stage only the exact files changed for the task (plus regenerated `public/data/*.json` only when their content actually changed).

## Unified Qualitative Rating Rubric (`profile`, `1–5` or `null`)
- **Single-version rule:** all 6 axes evaluate the **same working starter version without chase luxuries** (`Mageblood` and `Headhunter` are never core). If a mandatory item > ~20 div defines the build, mark `Over budget` + `budget: 1`.
- **`kind: "trap"` cards** always use all `null`s (`dmg/surv/clear/boss/budget/novelty: null`).
- **Two-phase scoring:** rate quickly on `brief` cards using the anchors below, then re-verify on `full` enrichment (with live `poe.ninja`, Trade2, and optional PoB2).
- **Diagnostic check** (signal to double-check, not a quota to game): per pack, `dmg` and `boss` average roughly `3.0–3.7` with `<= ~15%` at `5`.

| Axis | `5` | `4` | `3` | `2` | `1` | `null` |
|---|---|---|---|---|---|---|
| **`budget`** *(higher = cheaper, starter core only)* | `<= 1 div` | `1–5 div` *(or no mandatory uniques)* | `5–10 div` | `10–20 div` | `> 20 div` *(mandatory core)* | core price unknown / unpriced |
| **`novelty`** *(combo-based, ladder share)* | **True Sleeper only** (`0` live combo w/ control check) | confirmed rare live combo or fresh `1.0.0–1.0.1` tech *(cap without live check)* | `Rare on ladder` (`< 1%`) or known skill twist | popular off-top (`1–5%` asc) | `League Meta` (`>= 5%` asc / top archetype) | — |
| **`surv`** *(PoE2: Chaos 2× ES, Bleed/Poison bypass ES)* | `>= 30k EHP` proof **AND** `Chaos Res >= 60%` (or `CI`) **AND** Bleed/Poison answer | `20–30k EHP` / `CI`+ES / 2 strong layers (incl. high-EHP w/ weak Phys max hit) | `12–20k EHP` or capped res + 1 layer + flasks | `< 12k EHP` or clear hole (Chaos/Bleed/self-dmg) | glass cannon (`Abyssus` / 1 HP w/o mitigation) | unassessable |
| **`clear`** *(cap `4` w/o live proof)* | screen-wide 1-click + high mobility (live proven) | fast AoE / chain / explode, minimal setup | average 2-button or short delay | slow/narrow melee or heavy ramp | pure bosser | unassessable |
| **`boss`** *(cap `4` w/o PoB2/live proof)* | proven overlap/high ST w/o `on-kill` | strong ST w/ reliable uptime *(default `3` on `brief`)* | solid but positional/ramp/mana-gated | drops off without `on-kill` / corpses | pack-only | unassessable |
| **`dmg`** *(cap `4` w/o PoB2/live proof)* | proven top scaling (PoB2/live; unmodeled mechanics can't prove `5`) | 2+ clean `more` multipliers *(default `3` on `brief`)* | working baseline + 1 synergy | weak scaling / nerfed / low base | utility/tank-only concept | unassessable |
