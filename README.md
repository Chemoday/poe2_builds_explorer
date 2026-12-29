# PoE2 Build Atlas Planner (`my_tools/build_atlas/`)

**Live site:** https://chemoday.github.io/poe2_builds_explorer/

Unified Vue 3 + Vite + TypeScript build atlas and planner for **Path of Exile 2 (`1.0.0–1.0.1`, Conquerors of Wraeclast)**.
The UI, repository code, docs, and PoE2 game entity names are **English-only (`lang="en"`)**.

## Prerequisites
- **Node.js** 18+ (tested on `v24.2.0`) and **npm**
- **Python 3** (stdlib only for `scripts/sync_entities.py` and `scripts/serve.py`)
- Local `poe2brain` data (read-only defaults; override via env vars if needed):
  - `POE2BRAIN_DB` → `../../poe2brain/data/poe2.sqlite`
  - `POE2BRAIN_CACHE` → `~/.cache/poe2brain` (`builds.sqlite`, `http/*poe2scout*.json`)
  - `POE2_PRICE_BOOK` → `../../brainstorming/2026-12-26_sorceress/prices/book.json`

## Launch Instructions

### 1. First-time setup
```bash
cd /home/chemoday/projects/poe2char/my_tools/build_atlas
npm install
```

### 2. Development mode (hot reload)
```bash
npm run dev
```
Runs `scripts/sync_entities.py` and starts Vite on `http://localhost:5173/`.

### 3. Production build & local HTTP server (recommended)
This is a **multi-file** Vite app — always serve `dist/` over HTTP (opening `dist/index.html` directly via `file://` fails due to browser CORS restrictions on `fetch('./data/*.json')` and ES modules).

```bash
npm run verify   # sync + vitest + vue-tsc + vite build
npm run serve    # serves dist/ at http://127.0.0.1:4173/
```

### 4. Opening from Windows host (WSL2)
If `127.0.0.1` is not reachable from your Windows browser, bind to `0.0.0.0`:
```bash
python3 scripts/serve.py --host 0.0.0.0 --port 4173
```
Then open **`http://localhost:4173/`** in Windows (or `http://<WSL-IP>:4173/`, checking `<WSL-IP>` with `hostname -I`).

For Vite dev mode from Windows:
```bash
npm run sync && npx vite --host 0.0.0.0 --port 5173
```

## Available npm Scripts
| Script | What it does |
|---|---|
| `npm run sync` | Validates all `data/packs/*/builds/*.json` cards against `poe2.sqlite` + `entity_overrides.json`, attaches cached prices, and atomically writes `public/data/*.json` |
| `npm run dev` | Runs `sync`, then starts Vite dev server |
| `npm run test` | Runs Vitest suites (`richText`, `store`, `cssVars`, `dataIntegrity`) |
| `npm run build` | Runs `sync`, `vue-tsc --noEmit`, and multi-file `vite build` into `dist/` |
| `npm run build:ci` | Runs `vue-tsc --noEmit` and `vite build` without `sync` (used by GitHub Actions) |
| `npm run verify` | Full check: `sync` + `test` + `build` |
| `npm run preview` | Vite's built-in preview server for `dist/` |
| `npm run serve` | Zero-dependency Python HTTP server for `dist/` (`scripts/serve.py`) |
| `npm run migrate` | One-shot read-only migration from archival HTML/JSON atlases |

## Adding, Discovering & Enriching Builds (`one-file-per-build`)
- Each pack lives at `data/packs/<packId>/pack.json` with one JSON file per card in `data/packs/<packId>/builds/<build-id>.json` (validated against `data/schema/build-pack.schema.json`).
- After editing or adding cards, run `npm run verify` to refresh `public/data/*.json` and `dist/`.
- Unfinished cards (`brief` / `partial`) are automatically listed in `public/data/incomplete_queue.json`.
- Click **`+ Import JSON`** in the header to temporarily load a `BuildPack v1` or single `BuildCard` `.json` file into `localStorage` (with validation, export, and removal).

## GitHub Pages Deployment (CI/CD)
This app deploys as a static site via [`.github/workflows/pages.yml`](.github/workflows/pages.yml) on every push to `main` (and via manual `workflow_dispatch`).

Because GitHub Actions does not have access to the local `poe2brain` SQLite database or `poe2scout` cache:
1. Run `npm run verify` locally after editing cards or `data/entity_overrides.json`, and commit the regenerated `public/data/*.json` files.
2. CI runs `npm ci`, `npm run test`, and `npm run build:ci` (skipping `npm run sync`), then deploys `./dist` to GitHub Pages.
3. In the GitHub repository settings: **Settings -> Pages -> Build and deployment -> Source -> GitHub Actions**.

## Troubleshooting
- **Blank screen / "Failed to load atlas data":** make sure you opened the app via HTTP (`npm run dev` / `npm run serve`), not `file://`.
- **Port 4173 already in use:** pass another port (`python3 scripts/serve.py --host 0.0.0.0 --port 4180`).
- **Missing prices / `no feed`:** run with `python3 scripts/sync_entities.py --allow-missing-prices` if the local `poe2scout` cache is absent.
- **Patch drift warnings (`WARN: Override ...`):** `poe2.sqlite` updated past `1.0.0–1.0.1` — review entries in `data/entity_overrides.json` marked `"reason": "patch_drift"`.

## Repository Layout
- `data/packs/` — canonical one-file-per-build packs (`ranger-bow-spear`: 42, `sorceress-spell`: 48, `shadow-builds`: 21, `warbringer-builds`: 29, `druid-builds`: 24, `mercenary-builds`: 20, `huntress-builds`: 19, `witch-builds`: 15, `monk-builds`: 14, `duelist-builds`: 15, `theme-undead`: 8, `theme-companions`: 7, `theme-mana`: 8, `theme-thorns`: 8, `theme-charms-flasks`: 8, `theme-glory`: 9, `theme-elemental-ground`: 9, `theme-attributes`: 8, `theme-runic-ward`: 9, `theme-unusual-defence`: 8)
- `data/schema/build-pack.schema.json` — `BuildCard v1` JSON Schema
- `data/entity_overrides.json` — patch-drift & disambiguation overrides (`reason`, `validForPatch`)
- `public/data/` — generated runtime JSON (`manifest`, `classes`, `entities`, `packs`, `prices`, `incomplete_queue`)
- `scripts/` — `sync_entities.py`, `serve.py`, `migrate_legacy.py`
- `src/` — Vue 3 `<script setup lang="ts">` app (zero `v-html`, all 10 PoE2 classes styled, dynamic sticky filter height)
- `src/i18n/messages.ts` — UI localization (`en` default, `ru` toggle)
- `tests/` — Vitest suites (`richText`, `store`, `cssVars`, `dataIntegrity`)
- `SKILL.md` & `skills/` — agent playbooks (`discover-builds.md`, `add-passive-tree-pob.md`, `enrich-build-card.md`)
