# Skill: Multi-Pass Build Discovery & Card Creation

Use this playbook when the user asks to **discover new / non-obvious / sleeper / league-meta builds** for a given **class (or ascendancy)** and **rough build idea**, and add the resulting cards into `my_tools/build_atlas/data/packs/`.

> Language rule: Everything written into this repository (code, docs, overrides, new card files) is **English** (only `src/i18n/messages.ts` holds localized UI strings). All PoE2 entity names are strictly English.

---

## Required User Inputs
Ask only if genuinely missing:
1. **Class or Ascendancy** (canonical `poe2.sqlite` names from `passive_tree_classes`: `Witch`, `Ranger`, `Duelist`, `Shadow`, `Warrior`, `Sorceress`, `Huntress`, `Mercenary`, `Monk`, `Druid`).
2. **Rough build idea / constraints** (e.g., `"bow or strictly ranged spear, no crossbow"`, `"spell/magic caster"`, `"chaos DoT"`, `"minions"`, `"budget <= 15 div"`).
3. Optional: **target pack** (`packId`), **include league meta (`yes/no`)**, **depth** (`brief` cards vs `full` deep guides for top 1–2 picks).

---

## Preflight (Avoid Duplicates & Know Your DB)
1. Read `public/data/manifest.json` and list existing cards in `data/packs/<packId>/builds/` (or create `data/packs/<new-pack-id>/pack.json` + `builds/` if starting a new class/theme).
2. Read `data/schema/build-pack.schema.json` and `data/entity_overrides.json`.
3. Key local read-only sources (never edit `poe2brain/`):
   - Game DB: `../../poe2brain/data/poe2.sqlite`
   - Patch notes feed: `~/.cache/poe2brain/patch_feed/notes.sqlite` (`changes(url, patch, body)`)
   - Live ladder snapshot: `~/.cache/poe2brain/builds.sqlite` (`builds` table)
   - Local price cache: `~/.cache/poe2brain/http/*poe2scout*.json` + `../../brainstorming/2026-12-26_sorceress/prices/book.json`
   - CLI: `../../poe2brain/.venv/bin/poe2 <cmd> --json`

### Verified SQLite Schema Gotchas (Save Turns)
- `uniques`: `id, name, base_type, slot_category, req_level, implicits_json, explicits_json, is_live_poe2, dds_file` (note: **Foci use `slot_category = 'focii'`**, not `'focus'`).
- `gems`: `name, gem_kind, support_tier, required_level, tags_json, description, quality_stats_json, is_live_poe2, dds_file` (use `ORDER BY is_live_poe2 DESC`; unique-granted skills often have `is_live_poe2 = 0` but still hold valid descriptions!).
- `passive_nodes`: `node_id, name, is_keystone, is_notable, is_ascendancy, ascendancy_name, stats_json, connections_json` (prefer `is_ascendancy ASC` on name collisions like `Avalanche`).
- `augments`: `name, augment_type, slot_effects_json, bonded_effects_json, dds_file` (NOT `stats_json`).
- `anoints`: `name, emotion_1, emotion_2, emotion_3` (order-sensitive!).
- `builds.sqlite` (`builds`): `character, class_name, ascendancy_name, level, main_skill, skill_groups_json, support_gems_json, unique_items_json, keystones_json, anoints_json, ascendancy_notables_json, total_ehp, energy_shield, life, mana, spirit, ninja_url`.

### Class Start Node IDs (`passive_tree_classes`)
- `Witch` / `Sorceress`: `54447`
- `Ranger` / `Huntress`: `50459`
- `Duelist` / `Mercenary`: `50986`
- `Shadow` / `Monk`: `44683`
- `Druid`: `61525`
- `Warrior`: `47175`

---

## Multi-Pass Discovery Workflow

### Pass 1 — Patch Feed, Discovery CLI & Live Meta Landscape
1. Run `poe2` discovery tools (skip network calls if offline/sandboxed):
   - `../../poe2brain/.venv/bin/poe2 discover --json` (check ranked interaction hypotheses matching the class/theme).
   - `../../poe2brain/.venv/bin/poe2 wiki sleepers --json` (for fresh patch ideas).
2. Scan `patch_feed/notes.sqlite` for **new, reworked, buffed, nerfed, or bug-fixed** uniques, skills, lineage supports, keystones, and ascendancies matching the target class/idea:
   - Watch for **DB drift** where `poe2.sqlite` still holds pre-patch wording (e.g., `Astral Projection`, `Atziri's Allure`, `Rakiata's Flow`).
3. Query `builds.sqlite` filtered by `ascendancy_name` / `class_name`:
   - Summarize ascendancy share, top `main_skill`, medians (`total_ehp`, `energy_shield`, `life`, `mana`, `spirit`, CI rate), top uniques, and real `skill_groups_json` links.
   - If the user wants **League Meta** cards, group top archetypes into `category: "popular"` and collect real `ninja_url` entries (do not live-check URLs).

### Pass 2 — Exhaustive Database Sweep (Non-Obvious & Sleepers)
Run focused read-only Python sweeps over `poe2.sqlite` to find synergies missed by the ladder:
1. **Uniques** (`is_live_poe2 = 1`) across weapons, offhands, armour, jewellery, flasks, charms, and jewels — look for `Grants Skill:`, conversions, `per `, `when you`, `instead`, `ignore`, `limit`, `cooldown`, `recoup`, `extra `, `more `, `socket`.
2. **All Lineage Supports** (`gem_kind = 'lineage_support'`) matching the build's tags/mechanics.
3. **Active / Spirit / Meta / Support gems** (including cross-class skills usable by the target class, e.g., new `1.0.0` Shadow/Duelist skills).
4. **Augments** (`Rune`, `Soul Core`, `Idol`, `Ancient Rune`, `Legacy of ...`).
5. **Keystones & Ascendancy Notables** — compute BFS hop distances `d=N` from the class `start_node_id` via `passive_nodes.connections_json`.
6. **Cross-check every candidate against `builds.sqlite`:** count hits across all stored builds to label each find honestly:
   - **League Meta** (many ladder builds)
   - **Pro Proof** (`1–6` builds in `builds.sqlite` — record character name + `ninja_url`)
   - **True Sleeper** (`0/N` hits — mark `status: "needs_test"` and never invent a `poe.ninja` URL!)

### Pass 3 — Fact-Check, Trap Audit & Pricing
Before writing any card, try to **break** every synergy:
1. **PoE2 Rules Check (never port PoE1 rules!):**
   - Chaos deals **2× damage to ES** (does not bypass ES); Bleed & Poison bypass ES; `Chaos Inoculation` grants immunity to **Chaos AND Bleeding**.
   - Lv 60+ baseline checks: Elemental Res cap (`75%` + overcap), Chaos Res (or CI), Bleed/Poison answers, Spirit total, `STR/DEX/INT` requirements, weapon restrictions.
2. **Compatibility & Text Check:**
   - Verify support compatibility via `poe2 wiki supports "<Skill>" --json` or gem tags (e.g., `See Red` incompatible with `Ice Shot`, `Crimson Assault` breaking `Bloodmoon Crystals`, `Runeseeker's Call` accepting **Runes only**).
   - Cross-check every critical unique/support against `patch_feed/notes.sqlite`. When `poe2.sqlite` lags behind the latest patch, **add/update `data/entity_overrides.json`** with `"reason": "patch_drift"` and `"validForPatch": "1.0.x"`.
   - Record real nerfed/anti-synergy gotchas as dedicated **`kind: "trap"`, `category: "trap"`** cards.
3. **Price Check (local cache only, unless user asks for live Trade2):**
   - Extract cached `poe2scout` / `book.json` prices (never guess; mark missing/0 as no feed; flag random-roll jewels like `Prism of Belief` / `Heart of the Well` as floor prices).
   - If issuing live Trade2 lots separately, always include `account_name` + price next to the URL.

### Pass 4 — Write Cards, Sync, Verify & Commit
1. For each surviving idea (and trap card), write **one file**:
   `data/packs/<packId>/builds/<prefix>-<slug>.json`
   - Must match `data/schema/build-pack.schema.json` strictly (no `#` comments, unique `id`, valid `classes` + `ascendancies`, canonical `category`: `popular | elemental | chaos | physical | bow | spear | trigger | staff | tech | trap`).
   - Use **`kind: "build"`** for builds and **`kind: "trap"`** for traps (keeps ratings & `incomplete_queue.json` clean!).
   - Use unified **`profile`**: `{ dmg, surv, clear, boss, budget, novelty }` (`0..5 | null` — use `null` if unknown, `null`s for traps).
   - Wrap referenced items, skills, supports, notables, keystones, and keywords in `[[Entity Name]]` (no raw unescaped HTML other than `<b>`, `<i>`, `<code>`).
   - Set `provenance`: `{ source, patchVerified, verifiedInGame: false, updatedAt, updatedBy, pobCodePath: null }`.
   - Attach `referenceLinks` ONLY when extracted from real `builds.sqlite` / verified sources (`https://` only).
   - Leave `deepGuide: null` for `brief` cards (or populate all 5 sections for top 1–2 picks using [enrich-build-card.md](enrich-build-card.md) + [add-passive-tree-pob.md](add-passive-tree-pob.md)).
2. Keep `data/packs/<packId>/pack.json` metadata (`updatedAt`, `description`) accurate.
3. Run:
   ```bash
   cd /home/chemoday/projects/poe2char/my_tools/build_atlas
   npm run verify
   ```
   Fix any missing entities, unlinked tokens, override warnings, or test failures before committing.
4. Commit **only** the new/updated pack files, overrides (if changed), and regenerated `public/data/*.json` (if tracked).

---

## Multi-Pass Execution Strategy
- Stop adding breadth once new sweeps hit steep diminishing returns (typically 2–3 rounds: Pass 1–2 broad → Pass 3 niche augments/cross-class/lineage → finalize traps + `League Meta`).
- In the final reply, report:
  1. Count of new cards added (`League Meta` / `Pro Proof` / `Sleeper 0/N` / `Traps`).
  2. Top 3–5 standouts with honest caveats and what to verify in-game.
  3. Any `patch_drift` overrides added to `data/entity_overrides.json`.
  4. Confirmation of `npm run verify` output and git commit hash.
  5. Offer to enrich 1–2 favorites via [enrich-build-card.md](enrich-build-card.md) + [add-passive-tree-pob.md](add-passive-tree-pob.md) (or test them in headless PoB2).
