# Skill: Multi-Pass Build Discovery & Card Creation

Use this playbook when the user asks to **discover new / non-obvious / sleeper / league-meta builds** for a given **class (or ascendancy)** and **rough build idea**, and add the resulting cards into `my_tools/build_atlas/data/packs/`.

> Language rule: Everything in this repository (UI, code, docs, overrides, new card files) is **English-only** (`lang="en"`). All PoE2 entity names are strictly English.

---

## Required User Inputs
Ask only if genuinely missing:
1. **Class or Ascendancy** (canonical `poe2.sqlite` names from `passive_tree_classes`: `Witch`, `Ranger`, `Duelist`, `Shadow`, `Warrior`, `Sorceress`, `Huntress`, `Mercenary`, `Monk`, `Druid`).
2. **Rough build idea / constraints** (e.g., `"bow or strictly ranged spear, no crossbow"`, `"spell/magic caster"`, `"chaos DoT"`, `"minions"`, `"budget <= 15 div"`).
3. Optional: **target pack** (`packId`), **include league meta (`yes/no`)**, **depth** (`brief` cards vs `full` deep guides for top 1–2 picks).

---

## Tiers
| Tier | Scope | Browser / Trade2 | Writing | Verify |
|---|---|---|---|---|
| **1: `brief`** | Broad sweep of a class/ascendancy, `deepGuide: null` | No: local DBs and caches only | All approved cards in one batch | One `sync`, one audit, one `npm run verify`, one commit |
| **2: `full`** | 1–2 cards the user picked | Yes: live ladder + Trade2, see [enrich-build-card.md](enrich-build-card.md) | Target cards only | One `npm run verify`, one commit |

This playbook is Tier 1. Approval still comes first (Pass 4, step 1).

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
- `uniques`: `id, name, base_type, slot_category, req_level, implicits_json, explicits_json, is_live_poe2, drop_source, dds_file` (note: **Foci use `slot_category = 'focii'`**, not `'focus'`, and level is **`req_level`**, not `required_level`). `drop_source = 'No longer obtainable'` is a **warning, not a filter**: `The Fallen Formation` and `Thunderstep` carry it but are widely used, while `The Deepest Tower` and `Blessed Bonds` really are gone. Confirm with the `poe2scout` price, the live ladder, and Trade2.
- `gems`: `name, gem_kind, support_tier, required_level, tags_json, description, quality_stats_json, is_live_poe2, dds_file` (use `ORDER BY is_live_poe2 DESC`; unique-granted skills often have `is_live_poe2 = 0` but still hold valid descriptions!).
- `passive_nodes`: `node_id, name, is_keystone, is_notable, is_ascendancy, ascendancy_name, stats_json, connections_json` (prefer `is_ascendancy ASC` on name collisions like `Avalanche`).
- `augments`: `name, augment_type, slot_effects_json, bonded_effects_json, dds_file` (NOT `stats_json`).
- `anoints`: `name, emotion_1, emotion_2, emotion_3` (order-sensitive!).
- `builds.sqlite` (`builds`): `character, mode, class_name, ascendancy_name, level, main_skill, skill_groups_json, support_gems_json, unique_items_json, keystones_json, anoints_json, ascendancy_notables_json, total_ehp, energy_shield, life, mana, spirit, ninja_url`. Note: `builds.sqlite` is heavily skewed (e.g., can contain `hc_ssf` rows alongside `sc_trade`, and `0` rows for popular classes like `Monk`, `Deadeye`, or `Master at Arms`) — always check `mode` and class count `n` before drawing conclusions.
- Diacritic mismatch: `builds.sqlite` can strip accents (e.g., `Morrigan's Insight`), whereas `poe2.sqlite` uses the accented canonical name (`Mórrigan's Insight`). Normalize or add an alias when cross-checking.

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
   - `../../poe2brain/.venv/bin/poe2 discover run --live --top-k 1000 --json > <temp-file>` (the default returns only 20 hypotheses; save to a temporary file and filter by class/theme instead of printing it; `poe2 discover --json` without `run` fails).
   - `../../poe2brain/.venv/bin/poe2 wiki sleepers --json` (for fresh patch ideas).
2. Scan `patch_feed/notes.sqlite` for **new, reworked, buffed, nerfed, or bug-fixed** uniques, skills, lineage supports, keystones, and ascendancies matching the target class/idea:
   - Watch for **DB drift** where `poe2.sqlite` still holds pre-patch wording (e.g., `Astral Projection`, `Atziri's Allure`, `Rakiata's Flow`).
3. Query `builds.sqlite` filtered by `ascendancy_name` / `class_name`:
   - Summarize ascendancy share, top `main_skill`, medians (`total_ehp`, `energy_shield`, `life`, `mana`, `spirit`, CI rate), top uniques, and real `skill_groups_json` links.
   - If the user wants **League Meta** cards, group top archetypes into `category: "popular"`, tag their core mechanics/weapons in `secondaryCategories` (e.g., `["elemental", "bow"]`), and collect real `ninja_url` entries (do not live-check URLs).

### Pass 2 — Exhaustive Database Sweep (Non-Obvious & Sleepers)
Run focused read-only Python sweeps over `poe2.sqlite` to find synergies missed by the ladder:
1. **Uniques** (`is_live_poe2 = 1`) across weapons, offhands, armour, jewellery, flasks, charms, and jewels — look for `Grants Skill:`, conversions, `per `, `when you`, `instead`, `ignore`, `limit`, `cooldown`, `recoup`, `extra `, `more `, `socket`.
2. **All Lineage Supports** (`gem_kind = 'lineage_support'`) matching the build's tags/mechanics.
3. **Active / Spirit / Meta / Support gems** (including cross-class skills usable by the target class, e.g., new `1.0.0` Shadow/Duelist skills).
4. **Augments** (`Rune`, `Soul Core`, `Idol`, `Ancient Rune`, `Legacy of ...`).
5. **Keystones & Ascendancy Notables** — compute BFS hop distances `d=N` from the class `start_node_id` via `passive_nodes.connections_json`.
6. **Cross-check every candidate against `builds.sqlite` (check `mode` and class count `n` first!):**
   - `builds.sqlite` is **not** a random sample of the live ladder — never claim rarity from `0/total` across all rows. Always scope counts to the target class + mode + snapshot date (e.g., `0/38 Sorceress sc_trade, 2026-12-27`), and tag any `hc_ssf` reference character explicitly as `hc_ssf`.
   - **League Meta** (many ladder builds)
   - **Pro Proof** (`1–6` builds in `builds.sqlite` — record character name, `mode`, + `ninja_url`)
   - **Not seen in sample** (when class sample `n >= ~30` and `0` hits; write `"Not seen in sample (0/N <Class> <mode>, <YYYY-MM-DD>)"`, set `status: "needs_test"`, and never invent a `poe.ninja` URL!)
   - **Sample too small** (when class sample `n < ~30` — write `"sample too small (n=X)"` without any rarity label)
   - **Rare on ladder** — live count above `0` but below `1%` of the ascendancy. Always give numbers, scope and date: `Live ladder (item only): 13/10,241 ascended Sorceress; 159/248,394 total (poe.ninja, 2026-12-27)`.
   - **True Sleeper** — `0` live characters with the **combo** (not just one item), confirmed by the live ladder check below.
7. **Live ladder check (optional for `brief`; required for `True Sleeper`, `Rare on ladder`, ladder-based `League Meta` and `full`):** check only the top 3–5 candidates and pause at least 2.5 s between `poe.ninja` requests. Open `https://poe.ninja/poe2/builds/conquerorsofwraeclast?<filters>` and read `Found N characters`.
   - `class=<Ascendancy>`: use the ascendancy, never the base class (`class=Sorceress` returns only unascended characters; `ninja_search_url` from `poe2 ninja search --class` has the same flaw). Sum the ascendancies for a class total.
   - `items=<Unique>` or `items=A,B` (both equipped); `skills=<Skill>`; `allskills=<Gem>` also covers supports. Filters combine with `&`. `support=` / `supports=` do nothing.
   - **Unknown names and parameters are silently ignored.** Record the count without the new filter first: if adding it does not change the number, report `not verified`, never a result. A real `0` means the name was recognized.
   - A count shows who uses the items, not who plays the build: open 2–3 characters before claiming the same build exists.

### Pass 3 — Fact-Check & Pricing
Before writing any card, try to **break** every synergy:
1. **PoE2 Rules Check (never port PoE1 rules!):**
   - Chaos deals **2× damage to ES** (does not bypass ES); Bleed & Poison bypass ES; `Chaos Inoculation` grants immunity to **Chaos AND Bleeding**.
   - Lv 60+ baseline checks: Elemental Res cap (`75%` + overcap), Chaos Res (or CI), Bleed/Poison answers, Spirit total, `STR/DEX/INT` requirements, weapon restrictions.
2. **Compatibility & Text Check:**
   - Verify support compatibility via `poe2 wiki supports "<Skill>" --json` or gem tags (e.g., `See Red` incompatible with `Ice Shot`, `Crimson Assault` breaking `Bloodmoon Crystals`, `Runeseeker's Call` accepting **Runes only**).
   - Cross-check every critical unique/support against `patch_feed/notes.sqlite`. When `poe2.sqlite` lags behind the latest patch, **add/update `data/entity_overrides.json`** with `"reason": "patch_drift"` and `"validForPatch": "1.0.x"`.
   - Record a real nerf or anti-synergy as one line in `caveats` of the build it affects: what breaks and what to do instead. There are no separate warning cards. If the finding leads to something that works, make a build from it.
3. **Price Check (local cache only, unless user asks for live Trade2):**
   - Extract cached `poe2scout` / `book.json` prices (never guess; mark missing/0 as no feed; flag random-roll jewels like `Prism of Belief` / `Heart of the Well` as floor prices). When reading `~/.cache/poe2brain/http/*poe2scout*.json`, **filter URLs by `Conquerors`** (the `Leagues` cache can include older leagues with wrong `exPerDiv`, e.g. `123.4` instead of `357.2`).
   - If issuing live Trade2 lots separately, always include `account_name` + price next to the URL.
4. **Expensive Item Check (any item above the budget cap, default ~20 div):** a high price already tells you the item is strong. The question is how much the build loses without it.
   - Replace it with a **good rare in the same slot** (realistic mid-to-high rolls from `ModItem.lua`, not a perfect item) and run both in PoB2. If `builds.sqlite` has a `pob_code` for a reference character, this takes two `poe2 pob eval-xml` runs. Compare percentages, not absolute DPS, and check that `main_skill` is the same in both runs: `calculated_skill_group` shifts when an item grants a skill.
   - **The build stops working, or its mechanic comes from the item:** it is a real key unique. Keep it in `keyUniques`, add the `Over budget` tag and state the price in `statusNote`.
   - **The build still works on the rare:** the rare is the default, the unique is a late upgrade. Leave it out of `keyUniques` and write the loss, e.g. `rare Wand: about -1/3 DPS`.
   - Generic power items (`Mageblood`, `Headhunter`) are never key uniques. Fill `keyUniques` by hand: `sync` fills an empty list with every unique named in the card.
   - No PoB2 run possible (for example a `brief` batch without a reference code): write `not compared with a rare`. Do not mark a card `deprecated` for price alone.

### Pass 4 — Shortlist, Write Cards, Sync, Verify & Commit
1. **Interactive checkpoint:** present a concise shortlist of **3–7 strongest candidates** with honest sample labels, caveats, and cached prices, and **wait for user selection** before writing card files (unless the user explicitly asked to write everything immediately).
2. For each approved idea, write **one file**:
   `data/packs/<packId>/builds/<prefix>-<slug>.json`
   - Must match `data/schema/build-pack.schema.json` strictly (no `#` comments, unique `id`, valid `classes` + `ascendancies`, canonical `category`: `popular | elemental | chaos | physical | bow | spear | trigger | staff | tech`).
   - Add **`secondaryCategories`** when the build genuinely spans multiple categories (for `ALL / ANY` multi-category filtering, e.g., `Bow + Elemental`, `Chaos + Physical`, `Trigger + Staff`). Canonical order: `popular | elemental | chaos | physical | bow | spear | trigger | staff | tech`. Rules: unique values only, never repeat `category`, keep `"popular"` only on League Meta cards (normally primary). Note: in this atlas, `"staff"` covers Staff / Minion / Totem archetypes and `"bow"` excludes crossbows.
   - Use **`kind: "build"`**.
   - Use unified **`profile`**: `{ dmg, surv, clear, boss, budget, novelty }` (`1..5 | null` — follow the **Unified Qualitative Rating Rubric** in [../SKILL.md](../SKILL.md); `brief` caps `novelty/dmg/boss/clear <= 4` without live/PoB2 proof).
   - Wrap referenced items, skills, supports, notables, keystones, and keywords in `[[Entity Name]]` (no raw unescaped HTML other than `<b>`, `<i>`, `<code>`).
   - Set `provenance`: `{ source, patchVerified, verifiedInGame: false, updatedAt, updatedBy, pobCodePath: null, buildFile: null }` (only populate `buildFile` on `full` cards via [add-passive-tree-pob.md](add-passive-tree-pob.md#5-optional-generate-an-in-game-build-file-full-cards-only)).
   - Attach `referenceLinks` ONLY when extracted from real `builds.sqlite` / verified sources (`https://` only).
   - Leave `deepGuide: null` for `brief` cards (or populate all 5 sections for top 1–2 picks using [enrich-build-card.md](enrich-build-card.md) + [add-passive-tree-pob.md](add-passive-tree-pob.md)).
3. Keep `data/packs/<packId>/pack.json` metadata (`updatedAt`, `description`) accurate.
4. Audit the new cards (allow a non-Latin player nickname only if you know it is one):
   ```bash
   python3 - <pack-id> <<'PY'
   import glob, json, re, sys
   cyr = re.compile(r"[\u0400-\u04FF]+")
   seo_id = re.compile(r"^[a-z0-9][a-z0-9-]*$")
   for p in sorted(glob.glob(f"data/packs/{sys.argv[1]}/builds/*.json")):
       txt = open(p, encoding="utf-8").read()
       d = json.loads(txt)
       if cyr.search(txt): print("CYRILLIC", d["id"], set(cyr.findall(txt)))
       if not seo_id.match(d["id"]): print("BAD SEO ID", d["id"])
       if not (d.get("short") or "").strip(): print("EMPTY SHORT", d["id"])
       if "True Sleeper" in txt: print("CHECK LIVE LADDER PROOF", d["id"])
       sec = d.get("secondaryCategories") or []
       if sec and (len(sec) != len(set(sec)) or d["category"] in sec): print("BAD SECONDARY", d["id"], d["category"], sec)
   PY
   ```
   Update the pack count in `README.md` (`data/packs/` line).
5. Run:
   ```bash
   cd /home/chemoday/projects/poe2char/my_tools/build_atlas
   npm run verify
   ```
   This runs `sync`, `vitest`, `vue-tsc`, `vite build`, and `npm run seo` (`scripts/generate_seo.py`). Confirm `SEO OK:` prints the updated build page count, `noindex` count (deprecated only), and `sitemap.xml` URL count with zero `SEO WARN:` lines. Fix any missing entities, unlinked tokens, override warnings, SEO warnings/errors, or test failures before committing. (The root `meta description` build count is auto-updated in `dist/index.html` by `generate_seo.py`.)
6. Stage and commit **only** the intended new/updated pack files, overrides (if changed), optional `data/build_files/<id>.build` + `public/data/build_files/<id>.build` (if a `full` card adds one), and regenerated `public/data/*.json` (never use `git add -A`).

---

## Multi-Pass Execution Strategy
- Stop adding breadth once new sweeps hit steep diminishing returns (typically 2–3 rounds: Pass 1–2 broad → Pass 3 niche augments/cross-class/lineage → finalize `League Meta`).
- In the final reply, report:
  1. Count of new cards added (`League Meta` / `Pro Proof` / `Rare on ladder` / `Not seen in sample` / `True Sleeper`).
  2. Top 3–5 standouts with honest caveats and what to verify in-game.
  3. Any `patch_drift` overrides added to `data/entity_overrides.json`.
  4. Confirmation of `npm run verify` output and git commit hash.
  5. Offer to enrich 1–2 favorites via [enrich-build-card.md](enrich-build-card.md) + [add-passive-tree-pob.md](add-passive-tree-pob.md) (or test them in headless PoB2).
