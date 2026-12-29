# PoE2 Build Atlas

**Browse the atlas:** https://chemoday.github.io/poe2_builds_explorer/

**PoE2 Build Atlas** is an idea bank for **Path of Exile 2 (`1.0.0–1.0.1`, Conquerors of Wraeclast)** built to help you discover **distinct off-meta builds, unexpected skill-and-item synergies, and cross-class mechanics** — alongside the **interaction traps** that look good on paper but break in practice.

Instead of repeating the top five ladder builds, the atlas collects working concepts, rare live proofs, patch `1.0.0–1.0.1` reworks, and weird unique/support combinations in one browsable place so you can spark your next character idea fast.

## What's Inside

- **329 cards across 20 packs** — **274 build concepts** and **55 verified trap cards** covering all **10 PoE2 classes and 27 ascendancies**.
- **9 deep-guide builds** with passive tree skeletons, PoB2 exports, and live build references.
- **1,681 linked game entities** with hover tooltips, icons, patch-drift notes, and cached daily `poe2scout` prices.
- **6-axis honest ratings** (`dmg`, `surv`, `clear`, `boss`, `budget`, `novelty`) — theory concepts are clearly capped and separated from live-proven characters.

### 10 Class Atlases

| Pack | Cards | Focus |
|---|---:|---|
| Sorceress Spell & Meta Atlas | 48 | Stormweaver, Chronomancer, Disciple of Varashta |
| Ranger Atlas: Bow, Ranged Spear & Meta | 42 | Deadeye, Pathfinder — bow & ranged spear |
| Warrior Atlas | 29 | Warbringer, Titan, Smith of Kitava |
| Druid Atlas | 24 | Shaman & Oracle — shapeshift, storm, plant, runes |
| Shadow Atlas | 21 | Assassin & Infiltrator |
| Mercenary Atlas | 20 | Witchhunter, Tactician, Gemling Legionnaire |
| Huntress Atlas | 19 | Ritualist, Amazon, Spirit Walker |
| Witch Atlas | 15 | Infernalist, Blood Mage, Lich, Abyssal Lich |
| Duelist Atlas | 15 | Knight & Master at Arms |
| Monk Atlas | 14 | Martial Artist, Invoker, Acolyte of Chayula |

### 10 Cross-Class Theme Packs

- **Attributes: When 300 Strength Is a Weapon** (`8`) — attribute-stacking twists across classes
- **Glory: Skills That Charge Up** (`9`) — Banner, Chariot, Archon & Glory loops
- **Elemental Ground: The Floor Is Your Weapon** (`9`) — Wind, Tornado, Berek rings & ground surfaces
- **Runic Ward: A Shield You Can Spend** (`9`) — spendable Ward, Alloys & Guard banks
- **Theme: Undead, Spectres & Offerings** (`8`) — cross-class minions, corpses & Offerings
- **Theme: Mana Engines, Indigon & Divinity** (`8`) — MoM, Divinity, Indigon & Leech shells
- **Theme: Thorns, Block & Retaliation** (`8`) — Runic Tempering, Torchoak Step, Parry & Block
- **Theme: Charms, Flasks & Radical Belts** (`8`) — Waistgate, Cradle of Blood, Charm engines & trade-off belts
- **Unusual Defence: Do Not Take the Hit, Rewrite It** (`8`) — Low Life, Avoid Death, Stitched Demon & Unlucky math
- **Theme: Companions, Commands & Djinn** (`7`) — Squire, Keeper, Djinn & Command multipliers

## How to Explore

- **Filter by class or ascendancy** using color-coded class pills.
- **Combine multiple tags/categories** (`AND / OR`) to hunt for specific intersections — e.g. `bow` + `elemental` across all classes, or `staff` + `chaos`.
- **Hover any highlighted game term** to read its tooltip, patch `1.0.0–1.0.1` changes, and cached price without leaving the card.
- **Check the Traps** before buying uniques or allocating keystones — each trap documents the exact wording conflict, patch removal, or budget pitfall.
- **Separate core from luxury:** cards distinguish affordable starter shells from chase upgrades (`Mageblood`, `Headhunter`, etc.), and link directly to verified `poe.ninja` characters or PoB2 exports whenever available.
- **Import your own pack/card** via **`+ Import JSON`** in the header to test custom build ideas locally.

## Grounding & Limitations

- Every mechanic, unique line, support compatibility, and patch change is checked against local PoE2 game data (`poe2.sqlite`), official `1.0.0–1.0.1` patch notes, and PoB2 `Data/Skills/*.lua` — with known database drifts explicitly noted via `data/entity_overrides.json`.
- Ladder rarity labels distinguish **full live checks**, **small local snapshots**, and **untested theory ideas** (`needs_test`). No character DPS or prices are fabricated.
- Displayed prices are **cached daily snapshots** (`poe2scout` / fallback price book) for quick budgeting — always verify live Trade2 listings before crafting or buying.

## Running Locally

Requires **Node.js 18+**, **npm**, and **Python 3** (plus local `poe2brain` data only when running `sync`).

```bash
cd my_tools/build_atlas
npm install
npm run verify   # sync data + tests + typecheck + production build
npm run serve    # open http://127.0.0.1:4173/
```

For development hot reload: `npm run dev`. Always open the built app over HTTP (`serve` / `dev`), not `file://`.

## Contributing / Agent Playbooks

- Cards live one-per-file under `data/packs/<packId>/builds/<id>.json` (schema: `data/schema/build-pack.schema.json`).
- UI, code, docs, and PoE2 entity names are **English-only**.
- Contributor and agent workflows live in **[SKILL.md](SKILL.md)** (`skills/discover-builds.md`, `skills/enrich-build-card.md`, `skills/add-passive-tree-pob.md`).
- Pushes to `main` build and deploy automatically to GitHub Pages via `.github/workflows/pages.yml` (`public/data/*.json` is regenerated by `npm run verify`).
