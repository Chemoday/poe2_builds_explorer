# Skill: Add Passive Tree & PoB2 Export to a Build Card

Use this playbook when adding passive tree guidance, a PoB2 code, or `poe.ninja` references to an existing card in `my_tools/build_atlas/data/packs/<packId>/builds/<build-id>.json`.

## Inputs to Read First
1. Target card JSON: `data/packs/<packId>/builds/<build-id>.json`
2. Schema: `data/schema/build-pack.schema.json`
3. Local game DB (read-only): `../../poe2brain/data/poe2.sqlite`
   - `passive_tree_classes`: class `start_node_id` (`Sorceress`/`Witch`: `54447`, `Ranger`/`Huntress`: `50459`, `Duelist`/`Mercenary`: `50986`, `Shadow`/`Monk`: `44683`, `Druid`: `61525`, `Warrior`: `47175`).
   - `passive_nodes`: `node_id`, `name`, `is_keystone`, `is_notable`, `is_ascendancy`, `stats_json`, `connections_json`.
   - `anoints`: `name`, `emotion_1`, `emotion_2`, `emotion_3` (order-sensitive!).
   - `gems` / `uniques`: exact attribute (`req_str`, `req_dex`, `req_int`), Spirit reservation, and weapon restrictions.
4. Optional live ladder cache: `~/.cache/poe2brain/builds.sqlite` (`ninja_url`, `pob_code`, `keystones_json`, `anoints_json`, `spirit`, `energy_shield`, `life`, `mana`).

## Step-by-Step Procedure

### 1. Check for Real Live References First (Do NOT Invent URLs)
Query `~/.cache/poe2brain/builds.sqlite` for characters using the card's main unique / skill / keystone:
```sql
SELECT character, ascendancy_name, level, main_skill, spirit, ninja_url
FROM builds
WHERE unique_items_json LIKE '%<Unique>%' OR skill_groups_json LIKE '%<Skill>%'
ORDER BY level DESC, total_ehp DESC
LIMIT 5;
```
- If matching live characters exist, add them to `referenceLinks` with `kind: "ninja"` and label `"poe.ninja: <Character> (<Ascendancy> L<Level>)"`.
- **Do NOT fabricate `poe.ninja` links** for theory/sleeper builds with no ladder match. Live links do not need to be fetched online, just copied accurately from `builds.sqlite` (or user-provided URLs).

### 2. List Required Keystones, Notables & Budgets
From the card's `mechanics`, `entities`, and `flow`:
- Core Keystones (e.g., `Chaos Inoculation`, `Mind Over Matter`, `Withering Disintegration`, `Ancestral Bond`, `Embrace the Night`).
- Core Notables (e.g., `Eternal Agony`, `Warding Fetish`, `Whispers of Doom`, `Arcane Archery`, `Infusion of Power`).
- Hard requirements:
  - **Attributes** (`STR` / `DEX` / `INT` for weapons, shields like `Svalinn`, and gem requirements).
  - **Spirit** (sum of persistent buffs/meta gems, e.g. `Cast on Elemental Ailment` `100` + `Siphon Elements` `30` + `Mana Remnants` `30` = `160`).
  - **Defenses** (Lv 60+): Elemental Resistance cap (`75%` + overcap), `Chaos Resistance` (remember: Chaos deals **2×** damage to ES in PoE2; `CI` gives immunity to Chaos & Bleeding), Bleed/Poison answers, stun threshold.

### 3. Compute Shortest-Path BFS Skeleton from `start_node_id`
Run a read-only Python BFS over `passive_nodes.connections_json`:
- Compute exact hop distance `d=N` from the card's primary class `start_node_id` to every required Keystone/Notable.
- Always prefer `is_ascendancy = 0` when a notable name collides with an ascendancy node (e.g., `Avalanche`).
- Flag distant nodes (`d >= 20`) as **Anoint candidates** and pull the exact ordered recipe (`emotion_1 → emotion_2 → emotion_3`) from `anoints`.
- Record an honest **shortest/unoptimized skeleton** inside `deepGuide.treeStages`:
  ```json
  {
    "stage": "Core Keystone Path (from INT start 54447)",
    "goal": "Shortest BFS skeleton (~55 pts) before life/ES/attribute fill",
    "nodes": [
      { "name": "Chaos Inoculation", "distance": "d=16", "note": "Max Life = 1; Chaos & Bleed immune" },
      { "name": "Warding Fetish", "distance": "d=18", "note": "+30% inc Damage per Curse on you; +60% ES from Focus" }
    ]
  }
  ```
- Explicitly list **attribute / Spirit / ES travel fill** needed in an extra stage (do NOT pretend a bare 40-point BFS skeleton is a finished Lv 90 tree!).

### 4. Optional: Generate a Local PoB2 Snapshot (Headless `poe2brain`)
Only when you need real PoB2 numbers or a shareable import code:
- Use an isolated slot prefixed with `atlas_*` (e.g., `atlas_<build-id>` — **never overwrite `main`**!).
- Allocate the shortest path + attribute nodes + core uniques/gems using `/home/chemoday/projects/poe2char/poe2brain/.venv/bin/poe2 pob ...`.
- Run `mkdir -p data/pob` if missing, save the exported base64 code to `data/pob/<build-id>.txt`, and set `provenance.pobCodePath = "my_tools/build_atlas/data/pob/<build-id>.txt"`.
- If the build relies on a PoE2 `1.0.0–1.0.1` mechanic that PoB2 does not model cleanly (e.g. `Bloodmoon Crystals`, `Grasp of Undeath` at 1 HP, `Idle Hands`), state that explicitly in `statusNote` and keep `provenance.verifiedInGame = false`.
- **Note on `poe.ninja` / `pobb.in`:** Do NOT upload or publish externally without user permission. If the user provides a `pobb.in` / `poe.ninja` PoB URL, add it to `referenceLinks` with `kind: "pob"`.

### 5. Optional: Generate an In-Game `.build` File (`full` Cards Only)
To expose a one-click **`Download .build`** button for the PoE2 in-game Build Planner (verified working in PoE2 `1.0.1` directly from `poe2brain` / `BuildExportPoE2.lua` — no format conversion needed for `support_skills` strings or `<rgb>` item markup):
- **Prerequisites:** the card must have `detailLevel: "full"` (all 5 `deepGuide` sections populated) and a real PoB2 source (`data/pob/<build-id>.txt`, share code, or XML). Never attach `provenance.buildFile` to `brief` or `partial` cards.
- **Generate offline in a temporary `atlas_*` slot** (never overwrite `main`; prefer offline generation over client-side JS so the bundle does not duplicate PoB2 ID tables):
  ```bash
  POE2=/home/chemoday/projects/poe2char/poe2brain/.venv/bin/poe2
  SLOT="atlas_export_tmp"
  $POE2 pob load data/pob/<build-id>.txt --slot "$SLOT" --json
  $POE2 pob export --format .build --slot "$SLOT" --out data/build_files/<build-id>.build --json
  rm -f ~/.cache/poe2brain/pob_slots/"$SLOT".xml ~/.cache/poe2brain/pob_slots/"$SLOT".checkpoints.json
  ```
  *(In `poe2 pob export`, `.build` / `build` / `ggg_build` are aliases for `ggg_json`.)*
- **Clean up metadata** inside `data/build_files/<build-id>.build` (because `poe2 pob export` has no CLI flags for title/author/description):
  - `name`: clear card title (e.g., `"<Build Name> (<Ascendancy>)"`)
  - `author`: `"PoE2 Build Atlas"`
  - `description`: the card's plain-English `short`
  - Sanity-check that `ascendancy`, `passives` (array), `skills` (array), and `inventory_slots` look right for the card.
- **Wire into the card:** set `"buildFile": "<build-id>.build"` inside `provenance`.
  - Value must be a bare filename matching `^[a-zA-Z0-9][a-zA-Z0-9._-]*\.build$` (no directories, no `..`).
  - `scripts/sync_entities.py` validates the filename and JSON object, copies referenced files **only for `detailLevel: "full"`** into `public/data/build_files/`, and deletes stale `.build` files from `public/data/build_files/` automatically. Never hand-edit `public/data/build_files/`.
- **How the UI uses it:** `BuildShowcase.vue` computes `./data/build_files/<filename>` (strictly when `detailLevel === 'full'`) and renders **`Download .build`** both in the card header (`.sc-links-right`) and in the **`Tree (BFS)`** tab (`DeepGuideTabs.vue`). `validateImportedPack()` strips `buildFile` to `null` on user-imported packs.
- **In-game verification rule:** do not flip `provenance.verifiedInGame` to `true` just because the `.build` file imports cleanly — only after the user confirms the build mechanics in game.

### 6. Update Provenance & Verify
- Update `provenance.updatedAt` (ISO date), `provenance.updatedBy` (agent name), and `provenance.patchVerified`.
- Run:
  ```bash
  cd /home/chemoday/projects/poe2char/my_tools/build_atlas
  npm run verify
  ```
- Check `0` missing entities/tokens, all Vitest checks passing (including `.build` integrity when `provenance.buildFile` is set), and clean `vue-tsc` + `vite build`.
- Commit **only** the modified build file (plus optional `data/pob/<id>.txt`, `data/build_files/<id>.build`, `public/data/build_files/<id>.build`, and regenerated `public/data/*.json`).
