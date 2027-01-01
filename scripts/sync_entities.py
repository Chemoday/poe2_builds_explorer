#!/usr/bin/env python3
"""Validate all BuildPack v1 one-file-per-build packs under data/packs/,
resolve entities/classes read-only from poe2.sqlite + data/entity_overrides.json,
attach optional poe2scout cached prices (reusing book.json format when available),
and atomically emit public/data/{packs,entities,classes,prices,manifest,incomplete_queue}.json.
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]

DEFAULT_DB = Path(os.environ.get("POE2BRAIN_DB", str(REPO / "poe2brain" / "data" / "poe2.sqlite")))
DEFAULT_CACHE = Path(os.environ.get("POE2BRAIN_CACHE", str(Path.home() / ".cache" / "poe2brain")))
DEFAULT_BOOK = Path(
    os.environ.get(
        "POE2_PRICE_BOOK",
        str(REPO / "brainstorming" / "2026-12-26_sorceress" / "prices" / "book.json"),
    )
)
PACKS_DIR = ROOT / "data" / "packs"
BUILD_FILES_DIR = ROOT / "data" / "build_files"
OVERRIDES_PATH = ROOT / "data" / "entity_overrides.json"
OUT_DIR = ROOT / "public" / "data"
BUILD_FILES_OUT_DIR = OUT_DIR / "build_files"

TOKEN_RE = re.compile(r"\[\[([^\]]+)\]\]")
BUILD_FILE_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]*\.build$")
DG_SECTIONS = ("skills", "gear", "treeStages", "progression", "dontTake")
PROFILE_KEYS = ("dmg", "surv", "clear", "boss", "budget", "novelty")
VALID_CLASSES = {
    "Witch", "Ranger", "Duelist", "Shadow", "Warrior",
    "Sorceress", "Huntress", "Mercenary", "Monk", "Druid",
}
VALID_CATEGORIES = {
    "popular", "elemental", "chaos", "physical", "bow",
    "spear", "trigger", "staff", "tech",
}
VALID_KINDS = {"build", "note"}
VALID_STATUS = {"verified", "partial", "needs_test", "deprecated"}
FLOOR_RANDOM_PRICE_ITEMS = {
    "Prism of Belief",
    "Heart of the Well",
    "Against the Darkness",
    "From Nothing",
    "Megalomaniac",
    "Flesh Crucible",
    "The Adorned",
    "Voices",
    "Pale Sovereign's Demand",
}


def serialize_json(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"


def atomic_write_json(path: Path, payload: Any) -> bool:
    """Write compact JSON atomically only if content changed. Returns True if written."""
    text = serialize_json(payload)
    if path.exists() and path.read_text(encoding="utf-8") == text:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)
    return True


def read_json_if_exists(path: Path) -> Any:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def load_json_list(raw: str | None) -> list:
    if not raw:
        return []
    try:
        v = json.loads(raw)
        return v if isinstance(v, list) else []
    except Exception:
        return []


def compute_detail(card: dict) -> tuple[str, list[str]]:
    if card.get("kind") == "note":
        return "note", []
    dg = card.get("deepGuide")
    if not dg or not isinstance(dg, dict):
        return "brief", list(DG_SECTIONS)
    missing = [sec for sec in DG_SECTIONS if not (dg.get(sec) and len(dg.get(sec)) > 0)]
    if not missing:
        return "full", []
    if len(missing) == len(DG_SECTIONS):
        return "brief", missing
    return "partial", missing


def poe2db_url(name: str) -> str:
    slug = str(name).strip().replace(" ", "_").replace("'", "").replace(",", "").replace(":", "")
    return f"https://poe2db.tw/us/{slug}"


def collect_refs(card: dict) -> tuple[set[str], set[str]]:
    entities = set(card.get("entities") or []) | set(card.get("primaryIcons") or [])
    tokens: set[str] = set()

    def scan(obj: Any) -> None:
        if isinstance(obj, str):
            for t in TOKEN_RE.findall(obj):
                tokens.add(t.strip())
        elif isinstance(obj, list):
            for x in obj:
                scan(x)
        elif isinstance(obj, dict):
            for v in obj.values():
                scan(v)

    scan(card.get("flow"))
    scan(card.get("mechanics"))
    scan(card.get("caveats"))
    dg = card.get("deepGuide")
    if isinstance(dg, dict):
        for sk in dg.get("skills") or []:
            entities.update(sk.get("coreGems") or [])
            entities.update(sk.get("altGems") or [])
            scan(sk.get("notes"))
            scan(sk.get("meta"))
        for g in dg.get("gear") or []:
            scan(g)
        for st in dg.get("treeStages") or []:
            scan(st.get("goal"))
            for n in st.get("nodes") or []:
                if isinstance(n, dict) and n.get("name"):
                    entities.add(n["name"])
                    scan(n.get("note"))
        scan(dg.get("progression"))
        scan(dg.get("dontTake"))

    return {e for e in entities if e}, {t for t in tokens if t}


def validate_card(card: dict, pack_id: str, valid_asc: set[str]) -> list[str]:
    errs: list[str] = []
    if card.get("schemaVersion") != 1:
        errs.append(f"{pack_id}/{card.get('id')}: schemaVersion must be 1")
    cid = card.get("id")
    if not isinstance(cid, str) or not re.match(r"^[a-z0-9][a-z0-9-]*$", cid):
        errs.append(f"{pack_id}: invalid build id {cid!r}")
    if card.get("kind") not in VALID_KINDS:
        errs.append(f"{cid}: invalid kind {card.get('kind')!r}")
    if card.get("category") not in VALID_CATEGORIES:
        errs.append(f"{cid}: invalid category {card.get('category')!r}")
    sec_cats = card.get("secondaryCategories")
    if sec_cats is not None:
        if not isinstance(sec_cats, list):
            errs.append(f"{cid}: secondaryCategories must be a list")
        else:
            seen_sec: set[str] = set()
            for sc in sec_cats:
                if sc not in VALID_CATEGORIES:
                    errs.append(f"{cid}: invalid secondaryCategory {sc!r}")
                if sc == card.get("category"):
                    errs.append(f"{cid}: secondaryCategory {sc!r} duplicates primary category")
                if sc in seen_sec:
                    errs.append(f"{cid}: duplicate secondaryCategory {sc!r}")
                seen_sec.add(sc)
    if card.get("status") not in VALID_STATUS:
        errs.append(f"{cid}: invalid status {card.get('status')!r}")
    rev = card.get("revision")
    if rev is not None:
        if isinstance(rev, bool) or not isinstance(rev, int) or rev < 1 or rev > 999:
            errs.append(f"{cid}: revision must be an integer between 1 and 999, got {rev!r}")
    classes = card.get("classes") or []
    if not classes or any(c not in VALID_CLASSES for c in classes):
        errs.append(f"{cid}: invalid classes {classes!r}")
    for a in card.get("ascendancies") or []:
        if a not in valid_asc:
            errs.append(f"{cid}: unknown ascendancy {a!r}")
    prof = card.get("profile") or {}
    for k in PROFILE_KEYS:
        v = prof.get(k)
        if v is not None and (not isinstance(v, (int, float)) or v < 0 or v > 5):
            errs.append(f"{cid}: profile.{k}={v!r} out of range [0..5]")
    scaling = card.get("scaling")
    if scaling is not None:
        if not isinstance(scaling, dict):
            errs.append(f"{cid}: scaling must be an object or null")
        else:
            st = scaling.get("status")
            sv = scaling.get("value")
            bs = scaling.get("basis")
            note = scaling.get("note")
            if st not in ("rated", "not_calculable", "limited"):
                errs.append(f"{cid}: invalid scaling.status {st!r}")
            if st in ("not_calculable", "limited") and sv is not None:
                errs.append(f"{cid}: scaling.value must be null when status is {st!r}")
            if st == "rated" and (isinstance(sv, bool) or not isinstance(sv, int) or sv < 1 or sv > 5):
                errs.append(f"{cid}: scaling.value={sv!r} must be integer [1..5] when status is 'rated'")
            if bs is not None and bs not in ("est", "pob2", "live"):
                errs.append(f"{cid}: invalid scaling.basis {bs!r}")
            if not isinstance(note, str):
                errs.append(f"{cid}: scaling.note must be a string")
    prov = card.get("provenance")
    bf_name = prov.get("buildFile") if isinstance(prov, dict) else None
    if bf_name is not None:
        if not isinstance(bf_name, str) or ".." in bf_name or not BUILD_FILE_RE.match(bf_name):
            errs.append(f"{cid}: provenance.buildFile {bf_name!r} must be a safe *.build filename")
        else:
            bf_path = BUILD_FILES_DIR / bf_name
            if not bf_path.is_file():
                errs.append(f"{cid}: provenance.buildFile missing at {bf_path.relative_to(ROOT)}")
            else:
                try:
                    bf_obj = json.loads(bf_path.read_text(encoding="utf-8"))
                    if not isinstance(bf_obj, dict):
                        errs.append(f"{cid}: provenance.buildFile must be a JSON object")
                except Exception as exc:
                    errs.append(f"{cid}: provenance.buildFile invalid JSON: {exc}")
    return errs


def load_classes(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute(
        "SELECT name, base_str, base_dex, base_int, start_node_id, ascendancies_json, tree_version "
        "FROM passive_tree_classes ORDER BY name"
    ).fetchall()
    out = []
    for name, bstr, bdex, bint, start_id, asc_raw, tver in rows:
        ascs = [a["name"] for a in load_json_list(asc_raw) if isinstance(a, dict) and a.get("name")]
        out.append(
            {
                "name": name,
                "baseStr": bstr,
                "baseDex": bdex,
                "baseInt": bint,
                "startNodeId": start_id,
                "ascendancies": ascs,
                "treeVersion": tver,
            }
        )
    return out


def resolve_entity_from_db(conn: sqlite3.Connection, name: str) -> dict | None:
    cur = conn.cursor()
    # 1. Unique
    r = cur.execute(
        "SELECT name, slot_category, base_type, req_level, implicits_json, explicits_json, is_live_poe2, dds_file "
        "FROM uniques WHERE name = ? ORDER BY is_live_poe2 DESC LIMIT 1",
        (name,),
    ).fetchone()
    if r:
        slot = (r[1] or "").replace("focii", "focus")
        sub = f"Unique {r[2] or slot}" + (f" · Lv {r[3]}" if r[3] else "")
        return {
            "name": r[0],
            "kind": "unique",
            "slot": slot,
            "sub": sub,
            "implicits": load_json_list(r[4]),
            "lines": load_json_list(r[5]),
            "dds": r[7] or "",
            "url": poe2db_url(r[0]),
            "isLive": bool(r[6]),
        }

    # 2. Gem / Support / Lineage
    r = cur.execute(
        "SELECT name, gem_kind, support_tier, required_level, description, quality_stats_json, tags_json, is_live_poe2, dds_file "
        "FROM gems WHERE name = ? ORDER BY is_live_poe2 DESC, CASE gem_kind WHEN 'active' THEN 0 WHEN 'meta' THEN 1 WHEN 'spirit' THEN 2 WHEN 'lineage_support' THEN 3 ELSE 4 END LIMIT 1",
        (name,),
    ).fetchone()
    if r:
        gk = r[1] or "gem"
        kind = "lineage" if gk == "lineage_support" else ("support" if gk == "support" else "gem")
        sub_parts = [gk.replace("_", " ").title()]
        if r[2]:
            sub_parts.append(f"T{r[2]}")
        if r[3]:
            sub_parts.append(f"Lv {r[3]}")
        lines = [r[4]] if r[4] else []
        q = load_json_list(r[5])
        if q:
            lines.append("Quality / Stats: " + " · ".join(str(x) for x in q))
        return {
            "name": r[0],
            "kind": kind,
            "slot": gk,
            "sub": " · ".join(sub_parts),
            "implicits": [],
            "lines": lines,
            "dds": r[8] or "",
            "url": poe2db_url(r[0]),
            "isLive": bool(r[7]),
        }

    # 3. Passive node (prefer non-ascendancy on collision like Avalanche)
    r = cur.execute(
        "SELECT name, is_keystone, is_notable, is_ascendancy, ascendancy_name, stats_json, node_id, icon "
        "FROM passive_nodes WHERE name = ? ORDER BY is_ascendancy ASC, is_keystone DESC, is_notable DESC LIMIT 1",
        (name,),
    ).fetchone()
    if r:
        if r[1]:
            kind = "keystone"
            sub = "Keystone"
        elif r[3]:
            kind = "asc_notable"
            sub = f"Ascendancy · {r[4] or ''}".strip()
        elif r[2]:
            kind = "notable"
            sub = f"Notable ({r[6]})"
        else:
            kind = "passive"
            sub = f"Passive ({r[6]})"
        return {
            "name": r[0],
            "kind": kind,
            "slot": kind,
            "sub": sub,
            "implicits": [],
            "lines": load_json_list(r[5]),
            "dds": "",
            "url": poe2db_url(r[0]),
            "isLive": True,
        }

    # 4. Augment (Rune / Soul Core / Idol / Legacy)
    r = cur.execute(
        "SELECT name, augment_type, slot_effects_json, bonded_effects_json, dds_file FROM augments WHERE name = ? LIMIT 1",
        (name,),
    ).fetchone()
    if r:
        lines = []
        for label, raw_json in (("", r[2] or "{}"), ("Bonded · ", r[3] or "{}")):
            try:
                st = json.loads(raw_json)
                if isinstance(st, dict):
                    for slot_k, vals in st.items():
                        lines.append(f"{label}{slot_k}: " + "; ".join(str(x) for x in vals))
            except Exception:
                if raw_json and raw_json != "{}":
                    lines.append(f"{label}{raw_json}")
        return {
            "name": r[0],
            "kind": "augment",
            "slot": (r[1] or "augment").lower(),
            "sub": f"{r[1] or 'Augment'}",
            "implicits": [],
            "lines": lines,
            "dds": r[4] or "",
            "url": poe2db_url(r[0]),
            "isLive": True,
        }

    # 5. Keyword
    r = cur.execute(
        "SELECT term, category, definition_clean FROM keywords WHERE term = ? LIMIT 1",
        (name,),
    ).fetchone()
    if r:
        return {
            "name": r[0],
            "kind": "keyword",
            "slot": "keyword",
            "sub": f"Keyword · {r[1] or ''}".strip(" ·"),
            "implicits": [],
            "lines": [x.strip() for x in (r[2] or "").splitlines() if x.strip()],
            "dds": "",
            "url": poe2db_url(r[0]),
            "isLive": True,
        }

    return None


def load_prices(wanted_names: set[str], cache_dir: Path, book_path: Path) -> dict:
    book_ex_per_div = 357.2
    book_date = "unknown"
    book_entries: dict[str, float] = {}
    if book_path.is_file():
        book = json.loads(book_path.read_text(encoding="utf-8"))
        rate = book.get("rate") or {}
        if isinstance(rate.get("div"), (int, float)) and rate["div"] > 0:
            book_ex_per_div = float(rate["div"])
        if rate.get("when"):
            book_date = str(rate["when"])[:10]
        for k, v in (book.get("entries") or {}).items():
            if k.startswith("E|") and isinstance(v, (int, float)):
                book_entries[k[2:].lower()] = float(v)

    ex_per_div = book_ex_per_div
    snapshot_date = book_date
    found_scout_rate = False
    found_scout_date = False

    # Read local poe2scout http cache sorted newest first (Conquerors league only)
    scout_prices: dict[str, tuple[float, str]] = {}
    http_dir = cache_dir / "http"
    if http_dir.is_dir():
        files = []
        for p in glob.glob(str(http_dir / "*poe2scout*.json")):
            try:
                obj = json.loads(Path(p).read_text(encoding="utf-8"))
                files.append((float(obj.get("cached_at") or 0), obj))
            except Exception:
                continue
        files.sort(key=lambda x: x[0], reverse=True)
        for ts, obj in files:
            url = str(obj.get("key") or "")
            if "Conquerors" not in url:
                continue
            data = obj.get("data")
            items = data if isinstance(data, list) else (data.get("Items") if isinstance(data, dict) else [])
            if not isinstance(items, list):
                continue
            dt = datetime.fromtimestamp(ts).strftime("%Y-%m-%d") if ts else book_date
            if not found_scout_date and ts:
                snapshot_date = dt
                found_scout_date = True
            for it in items:
                if not isinstance(it, dict):
                    continue
                if (
                    not found_scout_rate
                    and it.get("CategoryApiId") == "currency"
                    and str(it.get("Text") or "").strip().lower() == "divine orb"
                ):
                    div_pr = it.get("CurrentPrice")
                    if isinstance(div_pr, (int, float)) and div_pr > 0:
                        ex_per_div = float(div_pr)
                        snapshot_date = dt
                        found_scout_rate = True
                        found_scout_date = True
                nm = (it.get("Name") or it.get("Text") or "").strip().lower()
                if not nm or nm in scout_prices:
                    continue
                pr = it.get("CurrentPrice")
                if isinstance(pr, (int, float)):
                    scout_prices[nm] = (float(pr), dt)

    # Also alias unaccented Morrigan's Insight -> Mórrigan's Insight
    items_out: dict[str, dict] = {}
    for nm in sorted(wanted_names):
        low = nm.lower()
        lookup_keys = [low]
        if low == "morrigan's insight":
            lookup_keys.append("mórrigan's insight")
        pr_ex: float | None = None
        dt = snapshot_date
        price_source = "missing"
        for lk in lookup_keys:
            if lk in scout_prices:
                pr_ex, dt = scout_prices[lk]
                price_source = "poe2scout"
                break
            if lk in book_entries:
                pr_ex = book_entries[lk]
                dt = book_date
                price_source = "price_book"
                break
        if pr_ex is None or pr_ex <= 0:
            items_out[nm] = {
                "ex": None,
                "div": None,
                "priceKind": "missing",
                "date": dt,
                "priceSource": "missing",
            }
        else:
            pk = "floor_random" if nm in FLOOR_RANDOM_PRICE_ITEMS else "exact"
            items_out[nm] = {
                "ex": round(pr_ex, 1),
                "div": round(pr_ex / ex_per_div, 2),
                "priceKind": pk,
                "date": dt,
                "priceSource": price_source,
            }

    return {
        "league": "Conquerors of Wraeclast",
        "exPerDiv": round(ex_per_div, 2),
        "snapshotDate": snapshot_date,
        "bookDate": book_date,
        "source": "poe2scout cache + price_book",
        "items": items_out,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate packs and sync public/data/*.json")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB)
    parser.add_argument("--cache", type=Path, default=DEFAULT_CACHE)
    parser.add_argument("--book", type=Path, default=DEFAULT_BOOK)
    parser.add_argument("--allow-missing-prices", action="store_true")
    args = parser.parse_args()

    if not args.db.is_file():
        raise SystemExit(f"poe2.sqlite not found: {args.db}")

    conn = sqlite3.connect(f"file:{args.db}?mode=ro", uri=True)
    classes = load_classes(conn)
    valid_asc = {a for c in classes for a in c["ascendancies"]}
    class_names = {c["name"] for c in classes}

    # Check DB version stamp for override staleness warnings
    db_patch = "1.0.0"
    try:
        r = conn.execute("SELECT tree_version FROM passive_tree_classes LIMIT 1").fetchone()
        if r and r[0]:
            db_patch = str(r[0])
    except Exception:
        pass

    overrides = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8")) if OVERRIDES_PATH.is_file() else {}
    stale_warnings: list[str] = []
    for k, ov in overrides.items():
        if ov.get("reason") == "patch_drift" and db_patch not in ("1_0", "1.0.0", "1.0.1"):
            stale_warnings.append(f"Override '{k}' (patch_drift, validFor={ov.get('validForPatch')}) — recheck against DB {db_patch}!")

    packs_out = []
    all_entities_needed: set[str] = set()
    all_tokens_needed: set[str] = set()
    seen_ids: set[str] = set()
    errors: list[str] = []
    incomplete_queue: list[dict] = []
    referenced_build_files: set[str] = set()

    for pack_file in sorted(PACKS_DIR.glob("*/pack.json")):
        pack_dir = pack_file.parent
        meta = json.loads(pack_file.read_text(encoding="utf-8"))
        pack_id = str(meta["id"])
        builds = []
        for bf in sorted((pack_dir / "builds").glob("*.json")):
            card = json.loads(bf.read_text(encoding="utf-8"))
            if card.get("id") in seen_ids:
                errors.append(f"Duplicate build id: {card.get('id')} in {bf}")
            seen_ids.add(card["id"])
            errors.extend(validate_card(card, pack_id, valid_asc))

            level, missing = compute_detail(card)
            card["detailLevel"] = level
            card["missingSections"] = missing
            card["packId"] = pack_id
            rev = card.get("revision")
            card["revision"] = rev if (isinstance(rev, int) and not isinstance(rev, bool) and 1 <= rev <= 999) else 1
            bf_name = (card.get("provenance") or {}).get("buildFile")
            if level == "full" and isinstance(bf_name, str) and BUILD_FILE_RE.match(bf_name) and ".." not in bf_name:
                referenced_build_files.add(bf_name)
            builds.append(card)

            ents, toks = collect_refs(card)
            all_entities_needed.update(ents)
            all_tokens_needed.update(toks)

            if level in ("brief", "partial"):
                incomplete_queue.append(
                    {
                        "id": card["id"],
                        "packId": pack_id,
                        "file": str(bf.relative_to(ROOT)),
                        "title": card["title"],
                        "classes": card["classes"],
                        "ascendancies": card["ascendancies"],
                        "category": card["category"],
                        "detailLevel": level,
                        "missingSections": missing,
                        "primaryIcons": card.get("primaryIcons") or [],
                        "verifiedInGame": bool((card.get("provenance") or {}).get("verifiedInGame")),
                    }
                )

        # Sort builds nicely inside each pack: popular first, then legacyId
        builds.sort(
            key=lambda b: (
                0 if b.get("category") == "popular" else 1,
                b.get("legacyId") if isinstance(b.get("legacyId"), int) else 9999,
                b["id"],
            )
        )
        packs_out.append({**meta, "buildCount": len(builds), "builds": builds})

    # Resolve all referenced entities + tokens
    needed = all_entities_needed | all_tokens_needed
    entities_out: dict[str, dict] = {}
    missing_refs: list[str] = []

    for nm in sorted(needed):
        if nm in overrides:
            ov = overrides[nm]
            dds = ov.get("dds") or ""
            # Backfill dds_file from DB if empty for gem/support/lineage/unique/augment
            if not dds and ov.get("kind") in ("gem", "support", "lineage", "unique", "augment"):
                db_ent = resolve_entity_from_db(conn, nm)
                if db_ent and db_ent.get("dds"):
                    dds = db_ent["dds"]
            entities_out[nm] = {
                "name": ov.get("title") or nm,
                "kind": ov.get("kind") or "keyword",
                "slot": ov.get("kind") or "keyword",
                "sub": ov.get("sub") or "",
                "implicits": [],
                "lines": list(ov.get("lines") or []),
                "dds": dds,
                "url": poe2db_url(ov.get("title") or nm),
                "isLive": True,
                "overrideReason": ov.get("reason") or "editorial",
                "validForPatch": ov.get("validForPatch") or "1.0.0-1.0.1",
            }
            continue

        if nm in valid_asc or nm in class_names:
            entities_out[nm] = {
                "name": nm,
                "kind": "ascendancy" if nm in valid_asc else "class",
                "slot": "ascendancy",
                "sub": "PoE2 Ascendancy" if nm in valid_asc else "PoE2 Class",
                "implicits": [],
                "lines": [f"{nm} — canonical PoE2 1.0.0 tree class/ascendancy."],
                "dds": "",
                "url": poe2db_url(nm),
                "isLive": True,
            }
            continue

        ent = resolve_entity_from_db(conn, nm)
        if ent:
            entities_out[nm] = ent
        else:
            missing_refs.append(nm)

    # Auto-populate keyUniques in memory for price badges (unique + lineage items in primaryIcons/entities)
    price_targets: set[str] = set()
    for pack in packs_out:
        for b in pack["builds"]:
            u_list = []
            for nm in (b.get("primaryIcons") or []) + (b.get("entities") or []):
                ent = entities_out.get(nm)
                if ent and ent["kind"] in ("unique", "lineage") and nm not in u_list:
                    u_list.append(nm)
                    price_targets.add(nm)
            if not b.get("keyUniques"):
                b["keyUniques"] = u_list[:8]

    prices_out = load_prices(price_targets, args.cache, args.book)
    if not prices_out["items"] and not args.allow_missing_prices:
        print("WARN: no prices resolved from poe2scout cache/book.json")

    if errors:
        print("VALIDATION ERRORS:")
        for e in errors:
            print("  -", e)
        raise SystemExit(1)

    if missing_refs:
        print(f"MISSING ENTITIES/TOKENS ({len(missing_refs)}): {missing_refs}")
        raise SystemExit(1)

    for w in stale_warnings:
        print("WARN:", w)

    # Manifest summary (preserve generatedAt when outputs are unchanged)
    now_ts = datetime.now().isoformat(timespec="seconds")
    all_builds = [b for p in packs_out for b in p["builds"]]
    data_changed = False
    for out_name, payload in (
        ("classes.json", classes),
        ("entities.json", entities_out),
        ("packs.json", packs_out),
        ("prices.json", prices_out),
    ):
        if atomic_write_json(OUT_DIR / out_name, payload):
            data_changed = True

    if referenced_build_files:
        BUILD_FILES_OUT_DIR.mkdir(parents=True, exist_ok=True)
        for bf_name in sorted(referenced_build_files):
            src_bf = BUILD_FILES_DIR / bf_name
            dst_bf = BUILD_FILES_OUT_DIR / bf_name
            raw_bf = src_bf.read_bytes()
            if not dst_bf.exists() or dst_bf.read_bytes() != raw_bf:
                tmp_bf = dst_bf.with_suffix(dst_bf.suffix + ".tmp")
                tmp_bf.write_bytes(raw_bf)
                os.replace(tmp_bf, dst_bf)
    if BUILD_FILES_OUT_DIR.is_dir():
        for existing_bf in sorted(BUILD_FILES_OUT_DIR.glob("*.build")):
            if existing_bf.name not in referenced_build_files:
                existing_bf.unlink()

    manifest_body = {
        "schemaVersion": 1,
        "dbTreeVersion": db_patch,
        "defaultLocale": "en",
        "packCount": len(packs_out),
        "totalCards": len(all_builds),
        "buildCount": sum(1 for b in all_builds if b["kind"] == "build"),
        "fullCount": sum(1 for b in all_builds if b["detailLevel"] == "full"),
        "partialCount": sum(1 for b in all_builds if b["detailLevel"] == "partial"),
        "briefCount": sum(1 for b in all_builds if b["detailLevel"] == "brief"),
        "entityCount": len(entities_out),
        "ddsCount": sum(1 for e in entities_out.values() if e.get("dds")),
        "packs": [{k: v for k, v in p.items() if k != "builds"} for p in packs_out],
    }
    manifest_path = OUT_DIR / "manifest.json"
    prev_manifest = read_json_if_exists(manifest_path)
    prev_manifest_body = (
        {k: v for k, v in prev_manifest.items() if k != "generatedAt"}
        if isinstance(prev_manifest, dict)
        else None
    )
    prev_manifest_ts = prev_manifest.get("generatedAt") if isinstance(prev_manifest, dict) else None
    manifest_ts = prev_manifest_ts if (not data_changed and prev_manifest_body == manifest_body and prev_manifest_ts) else now_ts
    manifest = {
        "schemaVersion": manifest_body["schemaVersion"],
        "dbTreeVersion": manifest_body["dbTreeVersion"],
        "generatedAt": manifest_ts,
        **{k: v for k, v in manifest_body.items() if k not in ("schemaVersion", "dbTreeVersion")},
    }
    atomic_write_json(manifest_path, manifest)

    queue_body = {
        "total": len(incomplete_queue),
        "items": sorted(incomplete_queue, key=lambda x: (0 if x["detailLevel"] == "partial" else 1, x["packId"], x["id"])),
    }
    queue_path = OUT_DIR / "incomplete_queue.json"
    prev_queue = read_json_if_exists(queue_path)
    prev_queue_body = (
        {k: v for k, v in prev_queue.items() if k != "generatedAt"}
        if isinstance(prev_queue, dict)
        else None
    )
    prev_queue_ts = prev_queue.get("generatedAt") if isinstance(prev_queue, dict) else None
    queue_ts = prev_queue_ts if (prev_queue_body == queue_body and prev_queue_ts) else now_ts
    atomic_write_json(
        queue_path,
        {
            "generatedAt": queue_ts,
            **queue_body,
        },
    )

    print(
        f"SYNC OK: {manifest['packCount']} packs, {manifest['totalCards']} cards "
        f"(builds={manifest['buildCount']}, "
        f"full={manifest['fullCount']}, partial={manifest['partialCount']}, brief={manifest['briefCount']}), "
        f"{manifest['entityCount']} entities ({manifest['ddsCount']} DDS), "
        f"{len(prices_out['items'])} price entries ({prices_out['snapshotDate']}, 1 div={prices_out['exPerDiv']} ex)"
    )


if __name__ == "__main__":
    main()
