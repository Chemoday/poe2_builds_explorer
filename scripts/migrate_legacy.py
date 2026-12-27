#!/usr/bin/env python3
"""One-shot read-only migration of legacy Ranger (34) + Sorceress (48) atlases
into the unified BuildPack v1 one-file-per-build layout under data/packs/.
Never modifies the source files.
"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]

RANGER_HTML = REPO / "brainstorming" / "2026-12-27_ranger_bow" / "index.html"
SORC_JSON = Path(
    os.environ.get(
        "SORC_SOURCE_JSON",
        "/home/chemoday/.gemini/antigravity-cli/brain/cb339d26-c70a-4e18-a9c3-be0ecf01749b/scratch/sorceress_builds.json",
    )
)
OUT_PACKS = ROOT / "data" / "packs"
OUT_OVERRIDES = ROOT / "data" / "entity_overrides.json"

VALID_CLASSES = {
    "Witch",
    "Ranger",
    "Duelist",
    "Shadow",
    "Warrior",
    "Sorceress",
    "Huntress",
    "Mercenary",
    "Monk",
    "Druid",
}
ASC_TO_CLASS = {
    "Deadeye": "Ranger",
    "Pathfinder": "Ranger",
    "Stormweaver": "Sorceress",
    "Chronomancer": "Sorceress",
    "Disciple of Varashta": "Sorceress",
}
PROFILE_MAP = {
    "dmg": "dmg",
    "Синергия": "dmg",
    "surv": "surv",
    "Защита": "surv",
    "clear": "clear",
    "Клир": "clear",
    "boss": "boss",
    "Боссинг": "boss",
    "budget": "budget",
    "Бюджет": "budget",
    "novelty": "novelty",
    "Новизна": "novelty",
}
CAT_MAP = {
    "meta": "trigger",
    "trigger_meta": "trigger",
    "chaos_curse": "chaos",
    "staff_wand_minion": "staff",
}
TOKEN_RE = re.compile(r"\[\[([^\]]+)\]\]")


def slugify(text: str, prefix: str, legacy_id: int) -> str:
    clean = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    if not clean:
        clean = f"build-{legacy_id}"
    short = clean[:48].rstrip("-")
    return f"{prefix}-{legacy_id}-{short}"


def normalize_profile(raw: dict | None) -> dict[str, int | float | None]:
    out: dict[str, int | float | None] = {
        "dmg": None,
        "surv": None,
        "clear": None,
        "boss": None,
        "budget": None,
        "novelty": None,
    }
    for k, v in (raw or {}).items():
        mapped = PROFILE_MAP.get(k)
        if mapped and isinstance(v, (int, float)):
            out[mapped] = v
    return out


def normalize_deep_guide(dg: dict | None) -> dict | None:
    if not dg or not isinstance(dg, dict):
        return None
    skills = []
    for sk in dg.get("skills") or []:
        if not isinstance(sk, dict):
            continue
        core = list(sk.get("coreGems") or sk.get("core_gems") or sk.get("links") or [])
        alt = list(sk.get("altGems") or sk.get("alt_gems") or sk.get("alt") or [])
        name = str(sk.get("name") or sk.get("gem") or (core[0] if core else ""))
        skills.append(
            {
                "name": name,
                "role": str(sk.get("role") or "SKILL"),
                "meta": str(sk.get("meta") or ""),
                "coreGems": core,
                "altGems": alt,
                "notes": str(sk.get("notes") or sk.get("note") or ""),
            }
        )

    gear = []
    for g in dg.get("gear") or []:
        if isinstance(g, dict):
            gear.append(
                {
                    "slot": str(g.get("slot") or ""),
                    "tier": str(g.get("tier") or "CORE"),
                    "choice": str(g.get("choice") or ""),
                    "alt": str(g.get("alt") or ""),
                    "notes": str(g.get("notes") or g.get("note") or ""),
                }
            )
        elif isinstance(g, (list, tuple)) and len(g) >= 2:
            gear.append(
                {
                    "slot": str(g[0] or ""),
                    "tier": "CORE",
                    "choice": str(g[1] or ""),
                    "alt": str(g[3]) if len(g) >= 4 else "",
                    "notes": str(g[2]) if len(g) >= 3 else "",
                }
            )

    tree_stages = []
    for st in dg.get("treeStages") or dg.get("tree_stages") or []:
        if isinstance(st, dict):
            raw_nodes = st.get("nodes") or []
            nodes = []
            for n in raw_nodes:
                if isinstance(n, dict):
                    nodes.append(
                        {
                            "name": str(n.get("name") or ""),
                            "distance": str(n.get("distance") or ""),
                            "note": str(n.get("note") or ""),
                        }
                    )
                elif isinstance(n, (list, tuple)) and len(n) >= 1:
                    nodes.append(
                        {
                            "name": str(n[0] or ""),
                            "distance": str(n[1]) if len(n) >= 2 else "",
                            "note": str(n[2]) if len(n) >= 3 else "",
                        }
                    )
                else:
                    nodes.append({"name": str(n), "distance": "", "note": ""})
            tree_stages.append(
                {
                    "stage": str(st.get("stage") or ""),
                    "goal": str(st.get("goal") or ""),
                    "nodes": nodes,
                }
            )
        elif isinstance(st, (list, tuple)) and len(st) >= 2:
            nodes = []
            for n in st[1] or []:
                if isinstance(n, (list, tuple)) and len(n) >= 1:
                    nodes.append(
                        {
                            "name": str(n[0] or ""),
                            "distance": str(n[1]) if len(n) >= 2 else "",
                            "note": str(n[2]) if len(n) >= 3 else "",
                        }
                    )
                else:
                    nodes.append({"name": str(n), "distance": "", "note": ""})
            tree_stages.append({"stage": str(st[0] or ""), "goal": "", "nodes": nodes})

    progression = []
    for pr in dg.get("progression") or []:
        if isinstance(pr, dict):
            progression.append(
                {
                    "tier": str(pr.get("tier") or ""),
                    "items": str(pr.get("items") or ""),
                    "result": str(pr.get("result") or ""),
                }
            )
        elif isinstance(pr, (list, tuple)) and len(pr) >= 2:
            progression.append(
                {
                    "tier": str(pr[0] or ""),
                    "items": str(pr[1] or ""),
                    "result": str(pr[2]) if len(pr) >= 3 else "",
                }
            )

    dont_take = [str(x) for x in (dg.get("dontTake") or dg.get("dont_take") or [])]

    return {
        "skills": skills,
        "gear": gear,
        "treeStages": tree_stages,
        "progression": progression,
        "dontTake": dont_take,
    }


def extract_asc_and_classes(raw_asc: list[str], default_class: str) -> tuple[list[str], list[str]]:
    classes = [default_class]
    asc: list[str] = []
    for a in raw_asc or []:
        if a in ("Either", "Any", f"Any {default_class}"):
            continue
        if a in ASC_TO_CLASS:
            if a not in asc:
                asc.append(a)
            cls = ASC_TO_CLASS[a]
            if cls not in classes:
                classes.append(cls)
        elif a in VALID_CLASSES:
            if a not in classes:
                classes.append(a)
    return classes, asc


def convert_build(b: dict, default_class: str, prefix: str, source_label: str) -> dict:
    raw_cat = str(b.get("category") or "tech").strip().lower()
    cat = CAT_MAP.get(raw_cat, raw_cat)
    kind = "trap" if cat == "trap" else "build"
    classes, asc = extract_asc_and_classes(b.get("asc") or [], default_class)
    legacy_id = int(b.get("id", 0))
    status = str(b.get("pob_status") or "needs_test")
    if status not in ("verified", "partial", "needs_test", "deprecated"):
        status = "needs_test"

    mechanics = list(b.get("mechanics") or [])
    # Fix unlinked [[Nightguard]] token on Sorceress #36 during migration
    if prefix == "sorc" and legacy_id == 36:
        mechanics = [m.replace("Nightguard", "[[Nightguard]]", 1) if "[[Nightguard]]" not in m else m for m in mechanics]

    pob_path = None
    if prefix == "sorc" and legacy_id == 101:
        pob_path = "brainstorming/2026-12-26_sorceress/data/pob/real_5div.txt"

    card = {
        "schemaVersion": 1,
        "id": slugify(str(b.get("title") or ""), prefix, legacy_id),
        "legacyId": legacy_id,
        "kind": kind,
        "title": str(b.get("title") or ""),
        "short": str(b.get("short") or ""),
        "classes": classes,
        "ascendancies": asc,
        "category": cat,
        "round": str(b.get("round") or "R1"),
        "isNewPatch": bool(b.get("is_new_1_0")),
        "status": status,
        "statusNote": str(b.get("pob_note") or ""),
        "tags": list(b.get("tags") or []),
        "primaryIcons": list(b.get("primary_icons") or []),
        "keyUniques": [],
        "entities": list(b.get("entities") or []),
        "flow": [[str(x[0]), str(x[1])] for x in (b.get("flow") or []) if isinstance(x, (list, tuple)) and len(x) >= 2],
        "mechanics": mechanics,
        "caveats": list(b.get("caveats") or []),
        "profile": normalize_profile(b.get("profile")),
        "provenance": {
            "source": source_label,
            "patchVerified": "1.0.1",
            "verifiedInGame": False,
            "updatedAt": "2026-12-27",
            "updatedBy": "migration",
            "pobCodePath": pob_path,
        },
        "deepGuide": normalize_deep_guide(b.get("deep_guide")),
    }
    return card


def write_pack(pack_id: str, meta: dict, builds: list[dict]) -> None:
    pack_dir = OUT_PACKS / pack_id
    builds_dir = pack_dir / "builds"
    builds_dir.mkdir(parents=True, exist_ok=True)
    # Remove stale files inside builds/ so re-running migrate stays clean
    for old in builds_dir.glob("*.json"):
        old.unlink()
    (pack_dir / "pack.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for card in builds:
        (builds_dir / f"{card['id']}.json").write_text(
            json.dumps(card, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )


def build_overrides(sorc_ck: dict) -> dict:
    overrides: dict[str, dict] = {}
    patch_drift = {"Astral Projection", "Atziri's Allure", "Rakiata's Flow"}
    disambig = {"Decay", "Impending Doom"}

    for key, val in sorc_ck.items():
        if key in ("Either", "Any Sorceress"):
            continue
        if isinstance(val, dict):
            entry = {
                "kind": val.get("kind") or "keyword",
                "title": val.get("title") or key,
                "sub": val.get("sub") or "",
                "lines": list(val.get("lines") or []),
                "dds": val.get("dds") or val.get("dds_file") or "",
            }
        elif isinstance(val, (list, tuple)) and len(val) >= 4:
            entry = {
                "kind": str(val[0]),
                "title": str(val[1]),
                "sub": str(val[2]),
                "lines": list(val[3]),
                "dds": "",
            }
        else:
            continue
        if key in patch_drift:
            reason = "patch_drift"
        elif key in disambig:
            reason = "disambiguation"
        else:
            reason = "editorial"
        entry["reason"] = reason
        entry["validForPatch"] = "1.0.0-1.0.1"
        overrides[key] = entry

    # Ensure Bloodwell & Nightguard are cleanly present as editorial/keyword overrides
    overrides.setdefault(
        "Nightguard",
        {
            "kind": "keyword",
            "title": "Nightguard",
            "sub": "Defence · Keystone Embrace the Night (1.0.0)",
            "lines": [
                "Base 100 + 10 per level (~1,000 at Lv90). Incoming Life/ES damage reserves Nightguard for 5s instead (cost: 0 Spirit)."
            ],
            "dds": "",
            "reason": "editorial",
            "validForPatch": "1.0.0-1.0.1",
        },
    )
    overrides.setdefault(
        "Bloodwell",
        {
            "kind": "keyword",
            "title": "Bloodwell",
            "sub": "Buff · Cradle of Blood Flask",
            "lines": [
                "Gain 1% of Damage as Extra Physical damage per 10 Flask charges consumed to grant it."
            ],
            "dds": "",
            "reason": "editorial",
            "validForPatch": "1.0.0-1.0.1",
        },
    )
    return overrides


def main() -> None:
    # 1. Ranger HTML -> ranger-bow-spear
    r_html = RANGER_HTML.read_text(encoding="utf-8")
    m = re.search(r"const ATLAS\s*=\s*(\{[\s\S]*?\});\s*\n", r_html)
    if not m:
        raise SystemExit(f"Could not extract ATLAS JSON from {RANGER_HTML}")
    r_atlas = json.loads(m.group(1))
    r_builds = [
        convert_build(b, "Ranger", "ranger", "brainstorming/2026-12-27_ranger_bow/findings.md")
        for b in r_atlas["builds"]
    ]
    write_pack(
        "ranger-bow-spear",
        {
            "schemaVersion": 1,
            "id": "ranger-bow-spear",
            "title": "Ranger Bow & Ranged Spear Atlas",
            "description": "34 bow & strictly ranged spear concepts + traps from PoE2 1.0.0 discovery (rounds 1–4).",
            "patch": "1.0.0-1.0.1",
            "league": "Conquerors of Wraeclast",
            "updatedAt": "2026-12-27",
        },
        r_builds,
    )

    # 2. Sorceress JSON -> sorceress-spell
    s_raw = json.loads(SORC_JSON.read_text(encoding="utf-8"))
    s_builds = [
        convert_build(b, "Sorceress", "sorc", "brainstorming/2026-12-27_sorceress_spell/findings.md")
        for b in s_raw["builds"]
    ]
    write_pack(
        "sorceress-spell",
        {
            "schemaVersion": 1,
            "id": "sorceress-spell",
            "title": "Sorceress Spell & Meta Atlas",
            "description": "48 Sorceress spell concepts, live poe.ninja meta archetypes (n=38), and traps (1.0.0–1.0.1).",
            "patch": "1.0.0-1.0.1",
            "league": "Conquerors of Wraeclast",
            "updatedAt": "2026-12-27",
        },
        s_builds,
    )

    # 3. Entity overrides
    overrides = build_overrides(s_raw.get("custom_keywords") or {})
    OUT_OVERRIDES.parent.mkdir(parents=True, exist_ok=True)
    OUT_OVERRIDES.write_text(json.dumps(overrides, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Verify unique IDs across all migrated packs
    all_ids = [b["id"] for b in r_builds + s_builds]
    dups = [i for i in set(all_ids) if all_ids.count(i) > 1]
    if dups:
        raise SystemExit(f"Duplicate build IDs generated: {dups}")

    print(f"Migrated Ranger: {len(r_builds)} builds -> data/packs/ranger-bow-spear/")
    print(f"Migrated Sorceress: {len(s_builds)} builds -> data/packs/sorceress-spell/")
    print(f"Total builds: {len(all_ids)}, overrides: {len(overrides)}")


if __name__ == "__main__":
    main()
