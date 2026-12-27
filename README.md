# PoE2 Build Atlas (`my_tools/build_atlas/`)

Unified Vue 3 + Vite + TypeScript build atlas for **Path of Exile 2 (`1.0.0–1.0.1`, Conquerors of Wraeclast)**.
Default UI language is **English (`lang="en"`)** with a live `EN / RU` switcher in the header. All PoE2 game entity names are strictly English.

## Quick Start

```bash
cd my_tools/build_atlas
npm install
npm run dev      # runs sync_entities.py + starts Vite dev server
```

### Build & Serve (multi-file — use HTTP, not `file://`)
```bash
npm run verify   # sync + vitest + vue-tsc + vite build
npm run serve    # serves dist/ via stdlib HTTP at http://127.0.0.1:4173/
```

## Adding / Enriching Builds (one-file-per-build)
- Each pack lives at `data/packs/<packId>/pack.json` with one JSON file per card in `data/packs/<packId>/builds/<build-id>.json`.
- Schema: `data/schema/build-pack.schema.json`.
- `npm run sync` validates every card, resolves all entities/icons read-only from `poe2.sqlite` + `data/entity_overrides.json`, attaches cached `poe2scout` prices (`public/data/prices.json`), computes `detailLevel` (`full` / `partial` / `brief` / `trap`), and outputs `public/data/incomplete_queue.json` for enrichment agents.
- Override env vars: `POE2BRAIN_DB`, `POE2BRAIN_CACHE`, `POE2_PRICE_BOOK`.

## Browser Import
Click **`+ Import JSON`** in the header to load a `BuildPack v1` or single `BuildCard` JSON file directly into `localStorage` (with schema validation, export, and removal).

## Layout
- `data/packs/` — canonical one-file-per-build source (`ranger-bow-spear`: 34, `sorceress-spell`: 48)
- `data/entity_overrides.json` — patch-drift & disambiguation overrides (`validForPatch`, `reason`)
- `scripts/migrate_legacy.py` — one-shot read-only converter from the archival HTML/JSON atlases
- `scripts/sync_entities.py` — validator + `public/data/*.json` builder
- `scripts/serve.py` — zero-dependency HTTP server for `dist/`
- `src/` — Vue 3 `<script setup lang="ts">` app (no `v-html`, zero undefined CSS vars)
- `tests/` — Vitest suites (`richText`, `store`, `cssVars`, `dataIntegrity`)
- `SKILL.md` & `skills/` — agent playbooks (`discover-builds.md`, `add-passive-tree-pob.md`, `enrich-build-card.md`)
