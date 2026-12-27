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
