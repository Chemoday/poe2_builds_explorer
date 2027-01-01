# PoE2 Build Atlas — Agent Skills

This directory (`my_tools/build_atlas/`) hosts the unified Vue 3 + Vite + TypeScript build atlas (`BuildPack v1`, one JSON file per build).

## Available Playbooks
- **[Discover New Builds (Multi-Pass)](skills/discover-builds.md)** — given a class/ascendancy and rough idea, run multi-pass discovery across `poe2.sqlite`, `patch_feed`, `builds.sqlite`, and `poe2scout` cache, fact-check every combo, and add validated `BuildCard v1` JSON files.
- **[Add Passive Tree / PoB2 Export](skills/add-passive-tree-pob.md)** — how to compute a shortest-path passive skeleton (`poe2.sqlite` BFS), verify attribute/Spirit/resist budgets, generate a local PoB2 export (`data/pob/<id>.txt`) and optional in-game `.build` file (`data/build_files/<id>.build`, `full` cards only), and attach real `poe.ninja` / `pob` `referenceLinks`.
- **[Enrich Brief / Partial Card](skills/enrich-build-card.md)** — how to pick a card from `public/data/incomplete_queue.json`, upgrade it from `brief`/`partial` to `full` (all 5 `deepGuide` sections, optional `.build` download), validate, and commit atomically.

## Golden Rules
1. **Default language:** UI, code, and skill docs are **English-only** (`lang="en"`); all PoE2 entity names are strictly **English**. Preserve existing Russian prose when editing migrated cards unless asked to translate.
2. **Never fabricate URLs, DPS, or prices.** Only attach `poe.ninja` links extracted from `builds.sqlite` (or explicitly verified sources). Never invent a `poe.ninja` URL for a theory/sleeper build.
3. **One build per file.** Edit only `data/packs/<packId>/builds/<build-id>.json` for the target card — never rewrite unrelated cards.
4. **Always verify before finishing:** run `npm run verify` (`sync` + `vitest` + `vue-tsc` + `vite build` + `npm run seo` via `scripts/generate_seo.py`).
5. **SEO metadata requirements (enforced by `scripts/generate_seo.py`):** every card `id` must be unique and match `^[a-z0-9][a-z0-9-]*$` (lowercase ASCII, digits, hyphens only); keep `short` non-empty in plain English (feeds `<meta name="description">`, OG, and JSON-LD); keep `provenance.updatedAt` in `YYYY-MM-DD` (feeds `sitemap.xml` `<lastmod>`); `status: "deprecated"` cards automatically get `noindex,follow` and are excluded from `sitemap.xml` and root links.
6. **Patch drift awareness:** check `data/entity_overrides.json` and `~/.cache/poe2brain/patch_feed/notes.sqlite` for `1.0.0–1.0.1` updates before trusting stale `poe2.sqlite` tooltip lines.
7. **Selective git commits only:** never run `git add -A`; stage only the exact files changed for the task (plus regenerated `public/data/*.json`, and `data/build_files/<id>.build` + `public/data/build_files/<id>.build` when changed).

## Unified Qualitative Rating Rubric (`profile`, `1–5` or `null`)
- **Single-version rule:** all 6 axes evaluate the **same working starter version without chase luxuries** (`Mageblood` and `Headhunter` are never core). If a mandatory item > ~20 div defines the build, mark `Over budget` + `budget: 1`.
- **`short` is the idea in plain words.** One sentence, or two short ones: what you do and what you get for it. Aim for about 110 characters, because the sidebar shows two lines; go longer only if the meaning needs it. No prices, patch numbers, EHP/DPS, ladder counts, player names, arrows or `[[...]]`: they belong in `statusNote`, `mechanics` and `caveats`. Keep a number only when it is the idea itself. Do not promise more than the card proves.
- **No separate warning cards.** Put a warning as one line into `caveats` of the build it affects: what breaks and what to do instead. If the finding leads to something that works, make a build from it.
- **Two-phase scoring:** rate quickly on `brief` cards using the anchors below, then re-verify on `full` enrichment (with live `poe.ninja`, Trade2, and optional PoB2).
- **Evidence sets the cap, not the detail level.** `brief` is enough for a provisional score. Text only: `dmg/surv/clear/boss` cap at `4`, default `3`. A live character with the same combo can unlock `5`, but only for the axis it proves. A `full` score is final: re-rate all 6 axes when a card becomes `full`.
- **A reference in chase gear does not prove the starter.** Check `unique_items_json` for `Mageblood`, `Headhunter`, `Kalandra's Touch` and other items above ~20 div before using its DPS or EHP. Use the median EHP, not the best character; mark `n=1` and `hc_ssf`.
- **Order:** split `keyUniques` into core and upgrades first, then `budget`, `novelty`, `surv`, `clear`, `boss`, `dmg`, with a reason of up to 10 words.
- **Batch re-rating:** one agent writes a table `id | old | new | reason`, a second one scores 10 stratified cards blind. Stop and fix the method if 2+ cards differ by 2+ points or the mean difference is `>= 0.8`. PoB2 only for disputed `5`s, up to 10 runs.
- **Diagnostic check** (signal to double-check, not a quota to game): per pack, `dmg` and `boss` average roughly `3.0–3.7` with `<= ~15%` at `5`.

| Axis | `5` | `4` | `3` | `2` | `1` | `null` |
|---|---|---|---|---|---|---|
| **`budget`** *(higher = cheaper, starter core only)* | `<= 1 div` **including starter rares**, rare prices confirmed | `1–5 div`, or cheap uniques + ordinary unpriced rares | `5–10 div`, or rares that need high ES + Spirit + `+levels` together | `10–20 div` | `> 20 div` *(mandatory core)* | core price or base gear unknown |
| **`novelty`** *(combo-based, ladder share)* | **True Sleeper only** (`0` live combo w/ control check) | confirmed rare live combo or fresh `1.0.0–1.0.1` tech *(cap without live check)* | `Rare on ladder` (`< 1%`) or known skill twist | popular off-top (`1–5%` asc) | `League Meta` (`>= 5%` asc / top archetype) | — |
| **`surv`** *(PoE2: Chaos 2× ES, Bleed/Poison bypass ES)* | `>= 30k EHP` proof **AND** `Chaos Res >= 60%` (or `CI`) **AND** Bleed/Poison answer **AND** a sound Phys max hit (PoB2 or live proof) | `20–30k EHP` / `CI`+ES / 2 strong layers (incl. high-EHP w/ weak Phys max hit) | `12–20k EHP` or capped res + 1 layer + flasks | `< 12k EHP` or clear hole (Chaos/Bleed/self-dmg) | glass cannon (`Abyssus` / 1 HP w/o mitigation) | unassessable |
| **`clear`** *(cap `4` w/o live proof)* | screen-wide 1-click + high mobility (live proven) | fast AoE / chain / explode, minimal setup | average 2-button or short delay | slow/narrow melee or heavy ramp | pure bosser | unassessable |
| **`boss`** *(cap `4` w/o PoB2/live proof)* | proven overlap/high ST w/o `on-kill` | strong ST w/ reliable uptime *(default `3` on `brief`)* | solid but positional/ramp/mana-gated | drops off without `on-kill` / corpses | pack-only | unassessable |
| **`dmg`** *(cap `4` w/o PoB2/live proof)* | proven top scaling (PoB2/live; unmodeled mechanics can't prove `5`) | 2+ clean `more` multipliers *(default `3` on `brief`)* | working baseline + 1 synergy | weak scaling / nerfed / low base | utility/tank-only concept | unassessable |

### Optional `scaling` Field (Separate from `profile` & Star Average)
- Stored as top-level optional `"scaling": { "value": 1..5 | null, "status": "rated" | "not_calculable" | "limited", "basis": "est" | "pob2" | "live" | null, "note": "one plain English phrase" }`.
- Excluded from `total` average and preview cards (`.pr-cells`); shown only in the opened showcase and sortable via `Scaling ↓` (only `rated` builds rank above `limited`, `not_calculable`, and unset cards).
- **`status: "rated"` (numeric `1–5`):** ONLY set when backed by a real comparison (`+20 div` on top of starter at the **same character level**) — either two PoB2 runs (`basis: "pob2"`) or two similar live characters differing in gear (`basis: "live"`). Preliminary geometric-mean bands `sqrt(DPS_ratio * EHP_ratio)`: `1: <1.15×`, `2: 1.15–1.3×`, `3: 1.3–1.6×`, `4: 1.6–2.2×`, `5: ≥2.2×`. (Do NOT score with the retired 4-question binary checklist — the 20-card calibration showed it clusters everything at 4–5.)
- **`status: "limited"` (`value: null`, `basis: null`):** default when no real comparison was run — write one plain-English phrase describing **what limits growth** (e.g., `"Weapon slot is locked to Nebuloch."`). Never write `"No main damaging skill specified"` to the player; if a card lacks a main skill, fix the card instead.
- **`status: "not_calculable"` (`value: null`):** mechanics PoB2 cannot model reliably (e.g., Thorns from your own hits, Impale, Necrotic Poison, skill copies, Shade/Totem explosions) with a short plain-English reason in `note`.
