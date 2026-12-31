#!/usr/bin/env python3
"""Fast recipe-driven PoB2 build runner & pre-flight validator.

Runs with poe2brain's Python venv (zero external deps):
  ../../poe2brain/.venv/bin/python scripts/fast_pob.py recipe.json [--out pob.txt] [--xml-out build.xml] [--no-pob] [--json]

Features:
- Short recipe.json (decisions only): base XML/code or "sqlite:<char>", level, weaponSet,
  config, dropNodes/addNodes, skillEdits, items (unique lookup / rare shorthand / keep / raw),
  jewels, probes (with optional StatSetIndex overrides), and variants.
- Fast offline pre-flight checks (<0.3s, zero subprocesses):
  * Incompatible support gems (DEAD LINK) via poe2brain.knowledge.support_matcher
  * Rare 3P/3S legality (2P/2S for jewels)
  * Belt Charm Slots vs equipped/active Charms
  * Active weaponSet weaponTypes mismatch (e.g. Herald of Ice / Shroud vs Trap)
  * Bonded rune warning on non-Shaman ascendancies
- One load per build variant, skills are switched inside the engine; variants run in parallel processes with a private slot folder.
- Compact <=30-line report with core stats, per-probe hits, variant % deltas, and errors.
"""
from __future__ import annotations

import argparse
import base64
import copy
import fcntl
import json
import os
import re
import sqlite3
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]
DEFAULT_DB = Path(os.environ.get("POE2BRAIN_DB", str(REPO / "poe2brain" / "data" / "poe2.sqlite")))
DEFAULT_BUILDS_DB = Path(os.environ.get("POE2_BUILDS_DB", str(Path.home() / ".cache" / "poe2brain" / "builds.sqlite")))
DEFAULT_POB_DATA = Path(
    os.environ.get(
        "POE2_POB_DATA",
        str(Path.home() / ".cache" / "poe2brain" / "pob2" / "PathOfBuilding-PoE2" / "src" / "Data"),
    )
)

JEWEL_BASES = {"Ruby", "Sapphire", "Emerald", "Diamond", "Time-Lost Ruby", "Time-Lost Sapphire", "Time-Lost Emerald"}
PROBE_KEYS = (
    "AverageDamage", "IgniteDPS", "TotalDotDPS", "CritChance", "Speed", "TotalDPS", "Cooldown", "ManaCost", "CombinedDPS",
)
CORE_KEYS = (
    "TotalEHP", "Life", "EnergyShield", "Mana", "ManaRegenRecovery",
    "Spirit", "SpiritUnreserved",
    "PhysicalMaximumHitTaken", "ColdMaximumHitTaken", "ChaosMaximumHitTaken",
    "FireResist", "FireResistOverCap", "ColdResist", "ColdResistOverCap",
    "LightningResist", "LightningResistOverCap", "ChaosResist",
    "Str", "ReqStr", "Dex", "ReqDex", "Int", "ReqInt",
    "Evasion", "EvadeChance", "DeflectChance", "EffectiveMovementSpeedMod",
)


def decode_pob_code(code: str) -> str:
    raw = code.strip()
    if raw.startswith("<?xml") or raw.startswith("<PathOfBuilding"):
        return raw
    b64 = raw.replace("-", "+").replace("_", "/")
    b64 += "=" * ((4 - len(b64) % 4) % 4)
    return zlib.decompress(base64.b64decode(b64)).decode("utf-8")


def encode_pob_code(xml: str) -> str:
    comp = zlib.compress(xml.encode("utf-8"), level=9)
    return base64.urlsafe_b64encode(comp).decode("ascii")


def xml_escape_text(t: str) -> str:
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&apos;")


def mid_roll_mod(text: str) -> str:
    """Replace PoE2 numeric ranges like (150-200) or (10.5-12.5) with midpoint."""
    def repl(m: re.Match[str]) -> str:
        a, b = float(m.group(1)), float(m.group(2))
        mid = (a + b) / 2.0
        if "." in m.group(1) or "." in m.group(2):
            return f"{mid:.1f}".rstrip("0").rstrip(".")
        return str(int(round(mid)))
    return re.sub(r"\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)", repl, text)


def load_base_xml(base_spec: str) -> str:
    if base_spec.startswith("sqlite:"):
        char = base_spec.split(":", 1)[1].strip()
        con = sqlite3.connect(f"file:{DEFAULT_BUILDS_DB}?mode=ro", uri=True)
        try:
            row = con.execute("SELECT pob_code FROM builds WHERE character = ?", (char,)).fetchone()
            if not row or not row[0]:
                raise SystemExit(f"ERROR: character '{char}' not found in {DEFAULT_BUILDS_DB}")
            return decode_pob_code(row[0])
        finally:
            con.close()
    p = Path(base_spec)
    if not p.exists():
        raise SystemExit(f"ERROR: base file not found: {p}")
    return decode_pob_code(p.read_text(encoding="utf-8"))


class GameLookup:
    def __init__(self, db_path: Path, pob_data: Path) -> None:
        self.db_path = db_path
        self.pob_data = pob_data
        self.con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
        self.con.row_factory = sqlite3.Row
        self._support_cache: dict[str, set[str] | None] = {}
        self._weapon_types_cache: dict[str, set[str] | None] | None = None
        self._skill_meta_cache: dict[str, dict[str, Any]] | None = None
        self._gm_db: Any = None
        self._match_fn: Any = None

    def close(self) -> None:
        self.con.close()

    extra_points = 0  # passive points above level + 24
    base_links: list[list[str]] = []  # gem groups of the reference player

    def unique(self, name: str) -> sqlite3.Row | None:
        row = self.con.execute("SELECT * FROM uniques WHERE name = ?", (name,)).fetchone()
        if row and self.base_item(row["base_type"]) is None:  # the database has only the item class as base: take PoB2's text
            for p in (self.pob_data / "Uniques").rglob("*.lua"):
                m = re.search(r"\[\[\s*\n" + re.escape(name) + r"\n(.+?)\n\]\]", p.read_text(encoding="utf-8", errors="ignore"), re.S)
                if not m:
                    continue
                lines = [re.sub(r"\{[^}]*\}", "", x) if not x.startswith("Source") else x for x in m[1].split("\n")]
                n = next((i for i, x in enumerate(lines) if x.startswith("Implicits:")), None)
                if n is None:
                    continue
                k = int(lines[n].split(":")[1])
                return {**dict(row), "base_type": lines[0], "implicits_json": json.dumps(lines[n + 1:n + 1 + k]), "explicits_json": json.dumps(lines[n + 1 + k:])}  # type: ignore[return-value]
        return row

    def base_item(self, name: str) -> sqlite3.Row | None:
        return self.con.execute("SELECT * FROM base_items WHERE name = ?", (name,)).fetchone()

    def augment(self, name: str) -> sqlite3.Row | None:
        return self.con.execute("SELECT * FROM augments WHERE name = ?", (name,)).fetchone()

    def is_support(self, name: str) -> bool:
        row = self.con.execute("SELECT gem_kind FROM gems WHERE name = ? ORDER BY gem_kind LIKE '%support%' LIMIT 1", (name,)).fetchone()
        return bool(row and "support" in (row[0] or ""))

    def compatible_supports(self, skill_name: str) -> set[str] | None:
        if skill_name in self._support_cache:
            return self._support_cache[skill_name]
        try:
            if self._gm_db is None:
                from poe2brain.knowledge.support_matcher import GamedataDB, match_supports_for_skill
                self._gm_db = GamedataDB(self.db_path, auto_sync=False)
                self._match_fn = match_supports_for_skill
            rep = self._match_fn(self._gm_db, skill_name, include_lineage=True, include_unobtainable=False)
            ok = {s.name for s in rep.supports}
            self._support_cache[skill_name] = ok
            return ok
        except Exception:
            self._support_cache[skill_name] = None
            return None

    def weapon_types_map(self) -> dict[str, set[str] | None]:
        if self._weapon_types_cache is not None:
            return self._weapon_types_cache
        mapping: dict[str, set[str] | None] = {}
        skills_dir = self.pob_data / "Skills"
        if skills_dir.exists():
            name_re = re.compile(r'name = "([^"]+)"')
            wt_re = re.compile(r"weaponTypes\s*=\s*\{([^}]*)\}", re.S)
            key_re = re.compile(r'\["([^"]+)"\]\s*=\s*true')
            for p in skills_dir.glob("*.lua"):
                txt = p.read_text(encoding="utf-8", errors="ignore")
                for block in txt.split('\nskills["')[1:]:
                    nm_m = name_re.search(block[:600])
                    if not nm_m:
                        continue
                    nm = nm_m.group(1)
                    wt_m = wt_re.search(block[:2200])
                    if wt_m:
                        mapping[nm] = set(key_re.findall(wt_m.group(1)))
                    elif nm not in mapping:
                        mapping[nm] = None
        self._weapon_types_cache = mapping
        return mapping

    def skill_meta_map(self) -> dict[str, dict[str, Any]]:
        """Data-driven map of active skills -> {level_reqs, target_cap_stat, target_caps}.
        Zero hardcoded skill names: parsed straight from PoB2 Data/Skills/*.lua."""
        if self._skill_meta_cache is not None:
            return self._skill_meta_cache
        out: dict[str, dict[str, Any]] = {}
        skills_dir = self.pob_data / "Skills"
        if skills_dir.exists():
            cap_stat_re = re.compile(r'"([^"]*(?:cannot_apply_to|does_not_apply_to)[^"]*(?:level|target|enemy|monster)[^"]*)"')
            for p in sorted(skills_dir.glob("act_*.lua")):
                txt = p.read_text(encoding="utf-8", errors="ignore")
                parts = txt.split('\nskills["')
                for block in parts[1:]:
                    nm_m = re.search(r'name = "([^"]+)"', block[:450])
                    if not nm_m:
                        continue
                    nm = nm_m.group(1)
                    if "support = true" in block[:700]:
                        continue
                    # Per-gem levelRequirement table (top-level levels = { ... } before statSets)
                    ss_pos = block.find("statSets =")
                    head = block[:ss_pos] if ss_pos != -1 else block
                    lv_reqs: dict[int, int] = {}
                    for lm in re.finditer(r"\[(\d+)\]\s*=\s*\{[^}]*levelRequirement\s*=\s*(\d+)", head):
                        lv_reqs[int(lm.group(1))] = int(lm.group(2))
                    # Target monster level cap stat from statSets
                    caps: dict[int, int] = {}
                    cap_stat = None
                    if ss_pos != -1:
                        ss = block[ss_pos:]
                        st_m = re.search(r"\bstats\s*=\s*\{([^}]*)\}", ss)
                        if st_m:
                            st_list = re.findall(r'"([^"]+)"', st_m.group(1))
                            cap_idx = next(
                                (i for i, s in enumerate(st_list) if cap_stat_re.search(f'"{s}"')),
                                -1,
                            )
                            if cap_idx >= 0:
                                cap_stat = st_list[cap_idx]
                                lv_m = re.search(r"\blevels\s*=\s*\{", ss)
                                if lv_m:
                                    sub = ss[lv_m.start():]
                                    for lm in re.finditer(r"\[(\d+)\]\s*=\s*\{\s*([^}]+)\}", sub):
                                        nums = re.findall(r"-?\d+(?:\.\d+)?", lm.group(2).split("statInterpolation")[0])
                                        if cap_idx < len(nums):
                                            caps[int(lm.group(1))] = int(float(nums[cap_idx]))
                    if nm not in out or caps:
                        out[nm] = {"level_reqs": lv_reqs, "cap_stat": cap_stat, "target_caps": caps}
        self._skill_meta_cache = out
        return out

    def gem_req_weights(self, name: str) -> dict[str, int]:
        row = self.con.execute("SELECT req_weights_json, gem_kind FROM gems WHERE name = ?", (name,)).fetchone()
        if not row:
            return {}
        try:
            w = json.loads(row["req_weights_json"] or "{}")
            return {"str": int(w.get("str", 0)), "dex": int(w.get("dex", 0)), "int": int(w.get("int", 0)), "kind": row["gem_kind"]}
        except Exception:
            return {}


def _rune_effect(aug_row: sqlite3.Row, item_class: str) -> str:
    effs = json.loads(aug_row["slot_effects_json"] or "{}")
    if item_class in effs and effs[item_class]:
        return str(effs[item_class][0])
    if item_class in ("Helmet", "Body Armour", "Gloves", "Boots", "Shield") and "Armour" in effs:
        return str(effs["Armour"][0])
    if item_class in ("Trap", "Bow", "Crossbow", "Quarterstaff", "Spear", "Dagger", "Claw", "Flail",
                      "One Hand Sword", "Two Hand Sword", "One Hand Axe", "Two Hand Axe",
                      "One Hand Mace", "Two Hand Mace", "Talisman") and "Martial Weapon" in effs:
        return str(effs["Martial Weapon"][0])
    if item_class in ("Wand", "Staff") and "Wand or Staff" in effs:
        return str(effs["Wand or Staff"][0])
    for v in effs.values():
        if v:
            return str(v[0])
    return ""


def _combine_rune_lines(lines: list[str]) -> list[str]:
    """Sum identical numeric rune enchant lines (e.g. two Greater Iron Runes -> 36%)."""
    if len(lines) <= 1:
        return lines
    counts: dict[str, int] = {}
    for ln in lines:
        counts[ln] = counts.get(ln, 0) + 1
    out: list[str] = []
    for ln, cnt in counts.items():
        if cnt == 1:
            out.append(ln)
        else:
            m = re.match(r"^(\+?)(\d+)(.*)$", ln)
            if m:
                out.append(f"{m.group(1)}{int(m.group(2)) * cnt}{m.group(3)}")
            else:
                out.extend([ln] * cnt)
    return out


def build_item_text(
    spec: Any,
    slot_name: str,
    gl: GameLookup,
    warnings: list[str],
    errors: list[str],
    ascendancy: str = "",
) -> tuple[str | None, str]:
    """Return (PoB item text or None, mode) where mode in ('keep','remove','set')."""
    if spec == "keep":
        return None, "keep"
    if spec == "remove" or spec is None:
        return None, "remove"
    is_jewel = slot_name.startswith("jewel:") or (isinstance(spec, str) and spec in JEWEL_BASES)

    if isinstance(spec, str):
        urow = gl.unique(spec)
        if urow:
            return build_item_text({"unique": spec}, slot_name, gl, warnings, errors, ascendancy)
        brow = gl.base_item(spec)
        if brow:
            return build_item_text({"normal": spec}, slot_name, gl, warnings, errors, ascendancy)
        errors.append(f"[{slot_name}] unknown unique/base: '{spec}'")
        return None, "remove"

    if not isinstance(spec, dict):
        errors.append(f"[{slot_name}] invalid item spec type: {type(spec).__name__}")
        return None, "remove"

    if "raw" in spec:
        raw = str(spec["raw"]).strip()
        p_cnt = sum(1 for ln in raw.splitlines() if ln.startswith("Prefix:") and "None" not in ln)
        s_cnt = sum(1 for ln in raw.splitlines() if ln.startswith("Suffix:") and "None" not in ln)
        max_aff = 2 if is_jewel else 3
        if p_cnt > max_aff or s_cnt > max_aff:
            errors.append(f"[{slot_name}] illegal raw rare: {p_cnt}P/{s_cnt}S (max {max_aff}P/{max_aff}S)")
        if "Bonded:" in raw and ascendancy and ascendancy != "Shaman":
            warnings.append(f"[{slot_name}] Bonded rune line inactive on {ascendancy}")
        return raw, "set"

    if "normal" in spec:
        bname = spec["normal"]
        brow = gl.base_item(bname)
        if not brow:
            errors.append(f"[{slot_name}] unknown normal base: '{bname}'")
            return None, "remove"
        imps = json.loads(brow["implicits_json"] or "[]")
        lines = ["Rarity: NORMAL", bname]
        if spec.get("quality"):
            lines.append(f"Quality: {int(spec['quality'])}")
        lines.append(f"Implicits: {len(imps)}")
        lines.extend(mid_roll_mod(x) for x in imps)
        return "\n".join(lines), "set"

    if "unique" in spec:
        uname = spec["unique"]
        urow = gl.unique(uname)
        if not urow:
            errors.append(f"[{slot_name}] unknown unique: '{uname}'")
            return None, "remove"
        base_type = urow["base_type"]
        brow = gl.base_item(base_type)
        if not brow:
            errors.append(f"[{slot_name}] base '{base_type}' of '{uname}' is not in the game data: PoB2 would equip nothing, give the item as raw text")
        imps = [mid_roll_mod(grant_level(x, spec)) for x in json.loads(urow["implicits_json"] or "[]")]
        exps = [mid_roll_mod(grant_level(x, spec)) for x in json.loads(urow["explicits_json"] or "[]")]
        runes, enchants = rune_lines(spec, brow["item_class"], slot_name, gl, errors) if brow else ([], [])
        # the database repeats some lines: a grant without a level (it would reset the skill to level 1) and a wrapped line in two halves
        granted = [x.split("Grants Skill: ", 1)[1] for x in imps if "Grants Skill: " in x]
        exps = [x for x in exps if not (x.startswith("Grants Skill: ") and any(g.endswith(x.split(": ", 1)[1]) for g in granted))]
        exps = [x for i, x in enumerate(exps) if not (i + 1 < len(exps) and f"{x} {exps[i + 1]}" in exps) and not (i and f"{exps[i - 1]} {x}" in exps)]
        imps = [re.sub(r"Has ([2-9]) Charm Slot$", r"Has \1 Charm Slots", x) for x in imps]
        rolls = spec.get("rolls") or {}
        for k, v in rolls.items():
            exps = [re.sub(r"\d+", str(v), e, count=1) if k.lower() in e.lower() else e for e in exps]
        if brow and brow["properties_json"]:
            props = json.loads(brow["properties_json"])
            if props.get("granted_skill") and not any("Grants Skill:" in x for x in imps):
                imps.append(f"Grants Skill: {props['granted_skill']}")
        if spec.get("enchant"):  # anoint
            enchants.append(f"{{enchant}}{spec['enchant']}")
        # Pull LevelReq from base or unique
        lvl_req = urow["req_level"] or (brow["drop_level"] if brow else 0) or 0
        lines = ["Rarity: UNIQUE", uname, base_type]
        if spec.get("quality") is not None:
            lines.append(f"Quality: {int(spec['quality'])}")
        if runes:
            lines.append("Sockets: " + " ".join("S" for _ in runes))
            lines += [f"Rune: {rn}" for rn in runes]
        if lvl_req:
            lines.append(f"LevelReq: {int(lvl_req)}")
        lines.append(f"Implicits: {len(enchants) + len(imps)}")
        lines.extend(enchants + imps)
        lines.extend(exps)
        return "\n".join(lines), "set"

    # Rare shorthand
    bname = spec.get("base", "")
    brow = gl.base_item(bname)
    if not brow:
        errors.append(f"[{slot_name}] unknown rare base: '{bname}'")
        return None, "remove"
    if not brow["is_live_poe2"]:
        errors.append(f"[{slot_name}] base '{bname}' does not drop in the live game")
    is_jewel = is_jewel or bname in JEWEL_BASES or brow["item_class"] == "Jewel"
    max_p = int(brow["max_prefixes"] or (2 if is_jewel else 3))
    max_s = int(brow["max_suffixes"] or (2 if is_jewel else 3))
    prefixes = list(spec.get("prefixes") or [])
    suffixes = list(spec.get("suffixes") or [])
    if len(prefixes) > max_p or len(suffixes) > max_s:
        errors.append(f"[{slot_name}] illegal rare '{bname}': {len(prefixes)}P/{len(suffixes)}S (max {max_p}P/{max_s}S)")

    runes, enchants = rune_lines(spec, brow["item_class"], slot_name, gl, errors)
    if spec.get("enchant"):
        enchants.append(f"{{enchant}}{spec['enchant']}")

    base_imps = [mid_roll_mod(grant_level(x, spec)) for x in (spec["implicits"] if "implicits" in spec else json.loads(brow["implicits_json"] or "[]"))]
    if spec.get("charmSlots") is not None:
        cs = int(spec["charmSlots"])
        base_imps.insert(0, f"Has {cs} Charm Slot" + ("s" if cs != 1 else ""))
    if brow["properties_json"]:
        props = json.loads(brow["properties_json"])
        if props.get("granted_skill") and not any("Grants Skill:" in x for x in base_imps):
            base_imps.append(f"Grants Skill: {props['granted_skill']}")
    if spec.get("grantsSkill") and not any("Grants Skill:" in x for x in base_imps):
        base_imps.append(f"Grants Skill: {spec['grantsSkill']}")
    all_imps = enchants + base_imps

    lines = ["Rarity: RARE", spec.get("name") or f"Starter {slot_name.replace(' ', '')}", bname]
    lines.append(f"Item Level: {int(spec.get('ilvl', 75))}")
    if spec.get("quality") is not None:
        lines.append(f"Quality: {int(spec['quality'])}")
    if runes:
        lines.append("Sockets: " + " ".join("S" for _ in runes))
        for rn in runes:
            lines.append(f"Rune: {rn}")
    lvl_req = int(spec.get("levelReq", brow["drop_level"] or 0))
    if lvl_req:
        lines.append(f"LevelReq: {lvl_req}")
    lines.append(f"Implicits: {len(all_imps)}")
    lines.extend(all_imps)
    lines.extend(prefixes)
    lines.extend(suffixes)
    return "\n".join(lines), "set"


def rune_lines(spec: dict[str, Any], item_class: str, slot_name: str, gl: GameLookup, errors: list[str]) -> tuple[list[str], list[str]]:
    """(rune names, enchant lines of their combined effect) of an item spec."""
    runes = list(spec.get("runes") or [])
    effects: list[str] = []
    for rn in runes:
        arow = gl.augment(rn)
        if not arow:
            errors.append(f"[{slot_name}] unknown rune/augment: '{rn}'")
            continue
        eff = _rune_effect(arow, item_class)
        if eff:
            effects.append(eff)
    return runes, [f"{{enchant}}{{rune}}{ln}" for ln in _combine_rune_lines(effects)]


def grant_level(text: str, spec: dict[str, Any]) -> str:
    """The level of a skill granted by an item follows the item level, it is not a roll: 19 unless `skillLevel` is given."""
    if "skillLevel" in spec:
        return re.sub(r"(Grants Skill: Level )(?:\(\d+-\d+\)|\d+)", rf"\g<1>{int(spec['skillLevel'])}", text)
    return re.sub(r"(Grants Skill: Level )\(\d+-\d+\)", r"\g<1>19", text)


def apply_stat_set_overrides(xml: str, overrides: list[list[Any]]) -> str:
    for eff, idx in overrides:
        eff_s = str(eff)
        idx_i = int(idx)
        pat = re.compile(rf'<Gem [^>]*skillId="{re.escape(eff_s.replace("Player", "ThrowPlayer"))}"[^>]*/>')
        if not pat.search(xml):
            pat = re.compile(rf'<Gem [^>]*skillId="{re.escape(eff_s)}"[^>]*/>')

        def repl(m: re.Match[str]) -> str:
            g = re.sub(r"\s*/>$", ">", m.group(0))
            return (
                g
                + f'<StatSetIndex grantedEffect="{eff_s}" index="{idx_i}"/>'
                + f'<StatSetCalcsIndex grantedEffect="{eff_s}" index="{idx_i}"/></Gem>'
            )
        xml = pat.sub(repl, xml)
    return xml


def apply_recipe_to_xml(
    base_xml: str,
    recipe: dict[str, Any],
    gl: GameLookup,
    warnings: list[str],
    errors: list[str],
) -> tuple[str, dict[str, str]]:
    """Apply recipe decisions onto base_xml and return (xml, final_slot_items_text)."""
    xml = re.sub(r"\s*<PlayerStat [^>]*/>", "", base_xml)
    xml = re.sub(r"(?s)<URL>.*?</URL>", "", xml)

    asc_m = re.search(r'ascendClassName="([^"]*)"', xml)
    ascendancy = asc_m.group(1) if asc_m else ""

    if recipe.get("level") is not None:
        xml = re.sub(r'(<Build [^>]*level=")\d+(")', rf'\g<1>{int(recipe["level"])}\2', xml, count=1)
    if recipe.get("mainSocketGroup") is not None:
        xml = re.sub(
            r'(<Build [^>]*mainSocketGroup=")\d+(")',
            rf'\g<1>{int(recipe["mainSocketGroup"])}\2',
            xml,
            count=1,
        )
    if recipe.get("weaponSet") is not None:
        ws = str(int(recipe["weaponSet"]))
        xml = re.sub(r'(<Items [^>]*weaponSet=")\d+(")', rf"\g<1>{ws}\2", xml, count=1)
        xml = re.sub(r'(<ItemSet [^>]*weaponSet=")\d+(")', rf"\g<1>{ws}\2", xml, count=1)

    if "config" in recipe and recipe["config"] is not None:
        cfg = recipe["config"]
        xml = re.sub(r'<Input boolean="true" name="[^"]*"/>\s*', "", xml)
        inputs: list[str] = []
        if isinstance(cfg, list):
            inputs = [f'<Input boolean="true" name="{c}"/>' for c in cfg]
        elif isinstance(cfg, dict):
            for k, v in cfg.items():
                if isinstance(v, bool):
                    if v:
                        inputs.append(f'<Input boolean="true" name="{k}"/>')
                else:
                    xml = re.sub(rf'<Input (?=[^>]*name="{re.escape(k)}")[^>]*/>\s*', "", xml)  # the later duplicate would win
                    inputs.append(f'<Input name="{k}" number="{v}"/>')
        xml = re.sub(r'(<ConfigSet id="1">)', r"\1" + "".join(inputs), xml, count=1)

    # Parse existing items and slots
    old_items = {i: b.strip() for i, b in re.findall(r'(?s)<Item id="(\d+)">(.*?)</Item>', xml)}
    slot_to_oldid: dict[str, str] = {}
    for m in re.finditer(r'<Slot [^>]*itemId="(\d+)"[^>]*name="([^"]*)"', xml):
        slot_to_oldid[m.group(2).replace("&apos;", "'")] = m.group(1)
    for m in re.finditer(r'<Slot [^>]*name="([^"]*)"[^>]*itemId="(\d+)"', xml):
        slot_to_oldid[m.group(1).replace("&apos;", "'")] = m.group(2)
    jewel_to_oldid: dict[str, str] = {
        nid: iid for iid, nid in re.findall(r'<Socket itemId="(\d+)" nodeId="(\d+)"', xml)
    }

    final_slots: dict[str, str] = {}
    new_items_xml: list[str] = []
    new_slot_id: dict[str, int] = {}
    next_id = max([int(i) for i in old_items] or [0]) + 1
    renamed: dict[str, str] = {}  # item id -> "title, base": skills granted by items refer to it

    def take_id(oid: str | None) -> int:
        """Keep the old item id, so that skill groups granted by the item keep their number."""
        nonlocal next_id
        if oid and oid != "0" and int(oid) not in new_slot_id.values() and int(oid) not in new_jewel_id.values():
            return int(oid)
        next_id += 1
        return next_id - 1

    new_jewel_id: dict[str, int] = {}

    # Equip slots
    item_specs = recipe.get("items") or {}
    all_slot_names = list(dict.fromkeys(list(slot_to_oldid.keys()) + list(item_specs.keys())))
    for sname in all_slot_names:
        if sname in item_specs:
            txt, mode = build_item_text(item_specs[sname], sname, gl, warnings, errors, ascendancy)
            if mode == "remove":
                continue
            if mode == "set" and txt:
                nid_ = take_id(slot_to_oldid.get(sname))
                new_items_xml.append(f'<Item id="{nid_}">\n{xml_escape_text(txt)}\n</Item>')
                new_slot_id[sname] = nid_
                final_slots[sname] = txt
                tl = txt.splitlines()
                renamed[str(nid_)] = f"{tl[1]}, {tl[2]}" if tl[0].endswith(("RARE", "UNIQUE")) else tl[1]
                continue
        # keep existing
        oid = slot_to_oldid.get(sname)
        if oid and oid != "0" and oid in old_items:
            nid_ = take_id(oid)
            new_items_xml.append(f'<Item id="{nid_}">\n{old_items[oid]}\n</Item>')
            new_slot_id[sname] = nid_
            final_slots[sname] = old_items[oid]

    # Jewels
    jewel_specs = recipe.get("jewels") or {}
    all_jewels = list(dict.fromkeys(list(jewel_to_oldid.keys()) + list(jewel_specs.keys())))
    for nid in all_jewels:
        if nid in jewel_specs:
            txt, mode = build_item_text(jewel_specs[nid], f"jewel:{nid}", gl, warnings, errors, ascendancy)
            if mode == "remove":
                continue
            if mode == "set" and txt:
                nid_ = take_id(jewel_to_oldid.get(nid))
                new_items_xml.append(f'<Item id="{nid_}">\n{xml_escape_text(txt)}\n</Item>')
                new_jewel_id[nid] = nid_
                final_slots[f"jewel:{nid}"] = txt
                continue
        oid = jewel_to_oldid.get(nid)
        if oid and oid != "0" and oid in old_items:
            nid_ = take_id(oid)
            new_items_xml.append(f'<Item id="{nid_}">\n{old_items[oid]}\n</Item>')
            new_jewel_id[nid] = nid_
            final_slots[f"jewel:{nid}"] = old_items[oid]

    if new_items_xml:
        xml = re.sub(r'(?s)<Item id="1">.*</Item>', lambda _m: "\n".join(new_items_xml), xml, count=1)

    for iid, nm in renamed.items():
        xml = re.sub(rf'source="Item:{iid}:[^"]*"', lambda _m: f'source="Item:{iid}:{xml_escape_text(nm)}"', xml)

    def repl_slot(m: re.Match[str]) -> str:
        sname = m.group(2).replace("&apos;", "'")
        return f'itemId="{new_slot_id.get(sname, 0)}"{m.group(1)}'

    xml = re.sub(r'itemId="\d+"( itemPbURL="" name="([^"]*)"/>)', repl_slot, xml)
    xml = re.sub(
        r"(?s)<Sockets>.*?</Sockets>",
        "<Sockets>" + "".join(f'<Socket itemId="{v}" nodeId="{k}"/>' for k, v in new_jewel_id.items()) + "</Sockets>",
        xml,
    )
    xml = re.sub(r"(?s)\s*<RuneSlot [^>]*/>", "", xml)

    # Augments with a limit count over the whole character
    used = [r for i in item_specs.values() if isinstance(i, dict) for r in (i.get("runes") or [])]
    for name in sorted(set(used)):
        row = gl.augment(name)
        if row is not None and row["limit_count"] and used.count(name) > row["limit_count"]:
            errors.append(f"[Rune] {name}: {used.count(name)} used, limit {row['limit_count']}")

    # Tree edits
    drop = {str(x) for x in (recipe.get("dropNodes") or [])}
    add = [str(x) for x in (recipe.get("addNodes") or [])]
    if drop or add:
        def edit_nodes(m: re.Match[str]) -> str:
            nodes = [n for n in m.group(1).split(",") if n and n not in drop]
            seen = set(nodes)
            for n in add:
                if n not in seen:
                    nodes.append(n)
                    seen.add(n)
            return f'nodes="{",".join(nodes)}"'
        xml = re.sub(r'nodes="([\d,]+)"', edit_nodes, xml, count=1)

    # Gem level cap & quality
    if recipe.get("gemLevelCap") is not None:
        cap = int(recipe["gemLevelCap"])
        def cap_gem(m: re.Match[str]) -> str:
            # A starter uses ordinary gems: no corrupted levels or quality over 20
            g = re.sub(r'(\bcorruptLevel=")[^"]*(")', r"\g<1>0\2", m.group(0))
            g = re.sub(r'(\bcorrupted=")true(")', r"\g<1>false\2", g)
            g = re.sub(r'(\blevel=")(\d+)(")', lambda k: k.group(1) + str(min(int(k.group(2)), cap)) + k.group(3), g)
            return re.sub(r'(\bquality=")(\d+)(")', lambda k: k.group(1) + str(min(int(k.group(2)), 20)) + k.group(3), g)
        xml = re.sub(r"<Gem [^>]*>", cap_gem, xml)
    if recipe.get("gemQuality") is not None:
        q = int(recipe["gemQuality"])
        xml = re.sub(r'(<Gem [^>]*quality=")\d+(")', rf"\g<1>{q}\2", xml)

    # Skill edits via ElementTree on <Skills>
    skill_edits = recipe.get("skillEdits") or []
    if skill_edits:
        root = ET.fromstring(xml)
        skills = root.findall("./Skills/SkillSet/Skill")
        for ed in skill_edits:
            op = ed.get("op")
            gidx = int(ed.get("group", 0))
            if gidx < 1 or gidx > len(skills):
                errors.append(f"[skillEdit] group {gidx} out of range (1..{len(skills)})")
                continue
            sk = skills[gidx - 1]
            if op == "disable":
                sk.attrib["enabled"] = "false"
            elif op == "enable":
                sk.attrib["enabled"] = "true"
            elif op == "remove":
                target = str(ed.get("gem", ""))
                for g in list(sk.findall("Gem")):
                    if g.attrib.get("nameSpec") == target:
                        sk.remove(g)
            elif op == "add":
                g_el = ET.SubElement(
                    sk, "Gem",
                    {
                        "nameSpec": str(ed["gem"]),
                        "level": str(int(ed.get("level", 1))),
                        "quality": str(int(ed.get("quality", 0))),
                        "enabled": "true",
                        "corruptLevel": "0",
                        "corrupted": "nil",
                    },
                )
                _ = g_el
            elif op == "replace":
                old_nm, new_nm = str(ed["gem"]), str(ed["with"])
                for g in sk.findall("Gem"):
                    if g.attrib.get("nameSpec") == old_nm:
                        g.attrib["nameSpec"] = new_nm
                        g.attrib.pop("gemId", None)
                        g.attrib.pop("skillId", None)
                        g.attrib.pop("variantId", None)
                        g.attrib.update(gem_ids(new_nm, gl.pob_data))
                        g.attrib["level"] = str(int(ed.get("level", g.attrib.get("level", "1"))))
            elif op in ("set_level", "set_quality"):
                target = str(ed.get("gem", ""))
                key = "level" if op == "set_level" else "quality"
                val = str(int(ed[key]))
                for g in sk.findall("Gem"):
                    if g.attrib.get("nameSpec") == target:
                        g.attrib[key] = val
            elif op == "set_corrupted":  # a deliberately corrupted gem, e.g. for "+1 to Level of all Corrupted Skill Gems"
                for g in sk.findall("Gem"):
                    if g.attrib.get("nameSpec") == str(ed.get("gem", "")):
                        g.attrib["corrupted"] = "true"
                        g.attrib["level"] = str(int(ed.get("level", g.attrib.get("level", "1"))))
            else:
                errors.append(f"[skillEdit] unknown op: '{op}'")
        xml = ET.tostring(root, encoding="unicode")

    return xml, final_slots


def gem_stat_req(level_req: int, multi: float) -> int:
    """Exact PoB2 CalcTools.lua calcLib.getGemStatRequirement for active gems."""
    if multi <= 0 or level_req <= 0:
        return 0
    req = round((5 + (level_req - 3) * 1.7) * ((multi / 100.0) ** 0.9)) + 4
    return 0 if req < 8 else req


def compute_req_sources(xml: str, final_slots: dict[str, str], gl: GameLookup, ws: int) -> dict[str, tuple[int, str]]:
    """Attribute highest ReqStr/ReqDex/ReqInt source across active-set gear, active gems, and support counts."""
    best: dict[str, tuple[int, str]] = {"str": (0, "-"), "dex": (0, "-"), "int": (0, "-")}
    inactive = ("Weapon 1 Swap", "Weapon 2 Swap") if ws == 1 else ("Weapon 1", "Weapon 2")
    for sname, txt in final_slots.items():
        if sname.startswith(("jewel:", "Flask", "Charm")) or sname in inactive:
            continue
        lines = [ln.strip() for ln in txt.splitlines() if ln.strip()]
        base_nm = lines[2] if len(lines) >= 3 and lines[0] in ("Rarity: RARE", "Rarity: UNIQUE") else (lines[1] if len(lines) >= 2 else "")
        brow = gl.base_item(base_nm)
        if not brow or not brow["properties_json"]:
            continue
        reqs = json.loads(brow["properties_json"]).get("requirements") or {}
        red_m = re.search(r"(\d+)% reduced Attribute Requirements", txt)
        mult = max(0.0, 1.0 - (int(red_m.group(1)) / 100.0)) if red_m else 1.0
        for a in ("str", "dex", "int"):
            val = int(round(int(reqs.get(a, 0) or 0) * mult))
            if val > best[a][0]:
                best[a] = (val, f"{base_nm} ({sname})")
    smeta = gl.skill_meta_map()
    sup_counts = {"str": 0, "dex": 0, "int": 0}
    root = ET.fromstring(xml)
    for sk in root.findall("./Skills/SkillSet/Skill"):
        if sk.attrib.get("enabled") == "false":
            continue
        for g in sk.findall("Gem"):
            if g.attrib.get("enabled") == "false":
                continue
            gnm = g.attrib.get("nameSpec", "")
            glv = int(g.attrib.get("level", "1") or 1)
            gw = gl.gem_req_weights(gnm)
            if not gw:
                continue
            if gw.get("kind") == "support":
                for a in ("str", "dex", "int"):
                    if gw[a] > 0:
                        sup_counts[a] += 5
            else:
                lreq = (smeta.get(gnm) or {}).get("level_reqs", {}).get(glv, 0)
                for a in ("str", "dex", "int"):
                    val = gem_stat_req(lreq, gw[a])
                    if val > best[a][0]:
                        best[a] = (val, f"{gnm} L{glv}")
    for a in ("str", "dex", "int"):
        if sup_counts[a] > best[a][0]:
            best[a] = (sup_counts[a], f"{sup_counts[a] // 5}x{a.upper()} supports")
    return best


def run_preflight_checks(
    xml: str,
    final_slots: dict[str, str],
    gl: GameLookup,
    warnings: list[str],
    errors: list[str],
) -> dict[str, tuple[int, str]]:
    root = ET.fromstring(xml)
    items_el = root.find("Items")
    ws = int(items_el.attrib.get("weaponSet", "1")) if items_el is not None else 1
    build_el = root.find("Build")
    build_lvl = int(build_el.attrib.get("level", "1")) if build_el is not None else 1
    target_lvl = 82 if build_lvl >= 80 else (min(build_lvl, 78) if build_lvl >= 65 else build_lvl)
    spent, points = tree_points(xml, gl.con)
    points += gl.extra_points
    if spent > points:
        errors.append(f"[Tree] {spent} passive points spent, level {build_lvl} has {points}: drop {spent - points} (dropNodes)")
    smeta = gl.skill_meta_map()

    # 1. Charm Slots check
    belt_txt = final_slots.get("Belt", "")
    # "Has (1-2) Charm Slot" is an unrolled range, then the line "Charm Slots: N" has the real number
    charm_mod = re.search(r"Has (\d+) Charm Slot", belt_txt) or re.search(r"Charm Slots: (\d+)", belt_txt)
    max_charms = 1 + (int(charm_mod.group(1)) if charm_mod else 0)
    active_charms = sum(
        1 for sl in root.findall("./Items/ItemSet/Slot")
        if sl.attrib.get("name", "").startswith("Charm ")
        and sl.attrib.get("itemId", "0") != "0"
        and sl.attrib.get("active") == "true"
    )
    if active_charms > max_charms:
        errors.append(f"[Charms] {active_charms} active charms exceed {max_charms} slot(s) (1 base + {max_charms - 1} belt)")

    # 2. Active weapon class for weaponTypes check
    w_slot = "Weapon 1 Swap" if ws == 2 else "Weapon 1"
    w_txt = final_slots.get(w_slot, "")
    w_class = None
    if w_txt:
        lines = [ln.strip() for ln in w_txt.splitlines() if ln.strip()]
        base_nm = lines[2] if len(lines) >= 3 and lines[0] in ("Rarity: RARE", "Rarity: UNIQUE") else (lines[1] if len(lines) >= 2 else "")
        brow = gl.base_item(base_nm)
        if brow:
            w_class = brow["item_class"]
    wt_map = gl.weapon_types_map()

    # 3. Skill group support compatibility + weaponTypes + data-driven target enemy level cap
    seen_caps: set[tuple[str, int]] = set()
    for idx, sk in enumerate(root.findall("./Skills/SkillSet/Skill"), 1):
        if sk.attrib.get("enabled") == "false":
            continue
        enabled_gem_els = [g for g in sk.findall("Gem") if g.attrib.get("enabled") != "false" and g.attrib.get("nameSpec")]
        gems = [g.attrib.get("nameSpec", "") for g in enabled_gem_els]
        if not gems:
            continue
        for g_el in enabled_gem_els:
            gnm = g_el.attrib.get("nameSpec", "")
            glv = int(g_el.attrib.get("level", "1") or 1)
            caps = (smeta.get(gnm) or {}).get("target_caps") or {}
            if caps and glv in caps and (gnm, glv) not in seen_caps:
                cap = caps[glv]
                if 0 < cap < target_lvl:
                    seen_caps.add((gnm, glv))
                    ok_lvs = sorted(lv for lv, cv in caps.items() if cv == 0 or cv >= target_lvl)
                    hint = f"raise to L{ok_lvs[0]}+" if ok_lvs else "raise gem level"
                    errors.append(f"[LevelCap G{idx}] '{gnm}' L{glv} caps targets at L{cap} (< L{target_lvl} for L{build_lvl} build; {hint})")
        active = gems[0]
        # A group may hold several active gems (meta gem + socketed skill): a support is fine if it fits any of them
        actives = [g for g in gems if g == active or not gl.is_support(g)]
        ok_sets = [s for s in (gl.compatible_supports(a) for a in actives) if s is not None]
        if ok_sets:
            for sup in gems:
                if sup not in actives and not any(sup in s for s in ok_sets):
                    known = any(actives[0] in v and sup in v for v in gl.base_links)  # a real player uses it: the game data may be incomplete
                    (warnings if known else errors).append(f"[DEAD LINK{'?' if known else ''} G{idx}] '{sup}' cannot support '{' / '.join(actives)}'"
                                                           + (" by the game data, but the reference uses it: test a variant without it" if known else ""))

        g_slot = sk.attrib.get("slot") or ""
        if w_class and active in wt_map and wt_map[active] is not None:
            # Skip skills granted directly by the inactive weapon set
            if (ws == 2 and g_slot in ("Weapon 1", "Weapon 2")) or (ws == 1 and g_slot in ("Weapon 1 Swap", "Weapon 2 Swap")):
                pass
            elif w_class not in wt_map[active]:
                warnings.append(f"[WeaponSet {ws}] '{active}' cannot be used with {w_class} (G{idx})")

    return compute_req_sources(xml, final_slots, gl, ws)


def parse_stats(xml: str) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in re.findall(r'<PlayerStat stat="([^"]*)" value="([^"]*)"', xml):
        out[k] = float(v) if re.match(r"^-?\d+(?:\.\d+)?$", v) else v
    return out


def tree_points(xml: str, con: sqlite3.Connection) -> tuple[int, int]:
    """(passive points spent, points a character of this level has). The limit level + 24 is measured: 209 of 362 sampled
    players spend exactly that, more only with ascendancy bonuses (Oracle, Master at Arms, some Pathfinders).
    Weapon set 1 and 2 share points, quest reward nodes and ascendancy nodes are free."""
    spec = re.search(r"(?s)<Spec [^>]*>.*?</Spec>", xml)
    if not spec:
        return 0, 0
    nodes = set((re.search(r'nodes="([^"]*)"', spec[0]) or ["", ""])[1].split(",")) - {""}
    sets = [set(v.split(",")) & nodes for v in re.findall(r'<WeaponSet\d nodes="([^"]*)"', spec[0])]
    free = {str(r[0]) for r in con.execute("SELECT node_id FROM passive_nodes WHERE is_ascendancy OR is_class_start OR is_free_allocate")}
    main = nodes - free - set().union(*sets)
    level = int((re.search(r'<Build [^>]*level="(\d+)"', xml) or ["", "1"])[1])
    return len(main) + max((len(s - free) for s in sets), default=0), level + 24


def gem_ids(name: str, pob_data: Path) -> dict[str, str]:
    """PoB2 ids of a gem, so that a swapped gem is written like a normal one."""
    f = pob_data / "Gems.lua"
    txt = f.read_text(encoding="utf-8", errors="ignore") if f.is_file() else ""
    for block in txt.split('\n\t["')[1:]:
        if f'name = "{name}"' not in block[:200]:
            continue
        got = {k: m[1] for k in ("gameId", "variantId", "grantedEffectId") if (m := re.search(k + r' = "([^"]+)"', block))}
        return {"gemId": got.get("gameId", ""), "variantId": got.get("variantId", ""), "skillId": got.get("grantedEffectId", "")}
    return {}


def merge_variant(base_recipe: dict[str, Any], var: dict[str, Any]) -> dict[str, Any]:
    r = copy.deepcopy(base_recipe)
    for k in ("level", "weaponSet", "mainSocketGroup", "config", "gemLevelCap", "gemQuality"):
        if k in var:
            r[k] = var[k]
    for k in ("dropNodes", "addNodes", "skillEdits"):
        if k in var:
            r[k] = list(r.get(k) or []) + list(var[k])
    for k in ("items", "jewels"):
        if k in var:
            r.setdefault(k, {}).update(var[k])
    if "probes" in var:
        r["probes"] = var["probes"]
    return r


def group_skills(xml: str) -> dict[int, list[str]]:
    out: dict[int, list[str]] = {}
    for i, m in enumerate(re.finditer(r"(?s)<Skill [^>]*>(.*?)</Skill>", xml), 1):
        out[i] = [n.replace("&apos;", "'") for n in re.findall(r'nameSpec="([^"]*)"', m.group(1))]
    return out


_CLAIM: Any = None  # the open lock file keeps the engine reserved while this process lives


def private_cache() -> None:
    """Reserve one warm PoB2 engine for this process. An engine start costs about 6 s, so engines stay alive
    for 5 idle minutes and the next run reuses them. Each has its own slot folder: `main` cannot be touched."""
    global _CLAIM
    if _CLAIM is not None and _CLAIM[0] == os.getpid():
        return
    real = Path(os.environ.get("ATLAS_REAL_CACHE") or os.environ.get("POE2BRAIN_CACHE_DIR") or Path.home() / ".cache" / "poe2brain")
    os.environ["ATLAS_REAL_CACHE"] = str(real)
    pool = Path(tempfile.gettempdir()) / f"atlas_pob_pool_{os.getuid()}"
    pool.mkdir(mode=0o700, exist_ok=True)
    if pool.stat().st_uid != os.getuid():
        raise RuntimeError(f"{pool} belongs to another user")
    for n in range(16):
        home = pool / f"w{n}"
        (home / "pob_slots").mkdir(parents=True, exist_ok=True)
        lock = open(home / "lock", "w")
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            break
        except OSError:
            lock.close()
    else:
        raise RuntimeError("all 16 PoB2 engines are busy")
    for f in real.iterdir():
        if f.name != "pob_slots" and not f.name.endswith(("-wal", "-shm", ".sock", ".pid", ".lock")) and not (home / f.name).exists():
            (home / f.name).unlink(missing_ok=True)
            (home / f.name).symlink_to(f)
    _CLAIM = (os.getpid(), lock)
    os.environ["POE2BRAIN_CACHE_DIR"] = str(home)
    from poe2brain.pob.daemon import ensure_background_daemon
    sock = ensure_background_daemon(home / "atlas.sock", idle_timeout_seconds=300)
    if sock:
        os.environ["POE2BRAIN_POB_SOCKET"] = str(sock)


def damage(p: dict[str, Any]) -> float:
    """What a probe is worth: the average hit, or the damage per second when that is larger (Ignite and minion builds)."""
    return max(p.get("AverageDamage", 0.0), p.get("TotalDotDPS", 0.0), p.get("MinionDPS", 0.0))


def minion_dps(export: str) -> float:
    """Damage per second of ONE minion (hits and damage over time) of the main skill of an exported build."""
    m = re.search(r'<MinionStat stat="CombinedDPS" value="([-\d.e+]+)"', export)
    return round(float(m[1]), 2) if m else 0.0


def split_probes(xml: str, probes: list[Any]) -> list[tuple[dict[str, int], list[int]]]:
    """Group probes that can share one load: (skill id -> part, probe numbers)."""
    passes: list[tuple[dict[str, int], list[int]]] = []
    for n, pr in enumerate(probes):
        parts = {str(a): int(b) for a, b in (pr[2] if len(pr) >= 3 and pr[2] else [])}
        for have, members in passes:
            # a probe without parts needs part 1, so it cannot share a load that moved the same group to another part
            clash = any(have.get(k, v) != v for k, v in parts.items()) or any(
                int(probes[m][1]) == int(pr[1]) and ((probes[m][2:] or [None])[0] or []) != ((pr[2:] or [None])[0] or []) for m in members)
            if not clash:
                have.update(parts)
                members.append(n)
                break
        else:
            passes.append((parts, [n]))
    return passes


def eval_probes_single_engine(svc: Any, xml: str, probes: list[Any], slot: str, lean: bool = False) -> tuple[dict[str, float], dict[str, Any], list[dict[str, Any]]]:
    """Load the build once per set of skill parts, then only switch the skill group (0.1 s instead of 2.4 s)."""
    names = group_skills(xml)
    every = {n for v in names.values() for n in v}
    passes = split_probes(xml, probes)
    core: dict[str, float] = {}
    meta: dict[str, Any] = {}
    rows: dict[int, dict[str, Any]] = {}
    for parts, members in passes:
        target = apply_stat_set_overrides(xml, [[k, v] for k, v in parts.items()]) if parts else xml
        st = svc.load_build(target, slot=slot, skill_group=int(probes[members[0]][1]))
        if not core:
            d = parse_stats(svc.export_build(slot, fmt="xml"))
            core = {k: float(d[k]) for k in CORE_KEYS if isinstance(d.get(k), (int, float))}
            meta = {"class": st.class_name, "asc": st.ascendancy_name, "level": st.level, "warnings": list(st.import_warnings)}
        for n in members:
            label, group = str(probes[n][0]), int(probes[n][1])
            want = list(names.get(group, []))

            def ask(g: int, query: str) -> dict[str, Any]:
                return svc.bridge.call("calc_breakdown", {"slot": slot, "query": query, "skillGroup": g, "limit": 1})

            found, res = group, {}
            for g in [group] + [x for k in range(1, 7) for x in (group - k, group + k) if x > 0]:
                try:
                    res = ask(g, "average")
                except Exception:
                    continue
                if g == group and res.get("activeSkillName") not in every:  # a skill that a support triggers has no gem of its own
                    want.append(res.get("activeSkillName"))
                if not want or res.get("activeSkillName") in want:
                    found = g
                    break
            d = {}
            for r in [res] + [ask(found, k) for k in (("dps",) if lean else ("dps", "CritChance", "Cooldown", "ManaCost"))]:
                d.update({o["key"]: o["value"] for o in r.get("matchedOutputs") or []})
            row: dict[str, Any] = {"label": label, "group": group, "skill": res.get("activeSkillName", "?")}
            if want and row["skill"] not in want:
                row["flag"] = "WRONG SKILL MEASURED, ignore"
            if not d.get("AverageDamage") and isinstance(d.get("AverageHit"), (int, float)):
                d["AverageDamage"] = d["AverageHit"]  # spells
            for k in PROBE_KEYS:
                if isinstance(d.get(k), (int, float)) and not isinstance(d.get(k), bool):
                    row[k] = round(float(d[k]), 2)
            if row.get("TotalDPS", 0) and row.get("AverageDamage", 0) and row["TotalDPS"] < row["AverageDamage"]:
                row["flag"] = "NO_TRIGGER_RATE"
            rows[n] = row
        # minion damage is only in the export of a build whose main skill is that minion skill, so it needs its own load
        for n in members:
            row = rows[n]
            if row["skill"] != "?" and not row.get("flag") and damage(row) <= 0:
                svc.load_build(target, slot=slot, skill_group=row["group"])
                dps = minion_dps(svc.export_build(slot, fmt="xml"))
                if dps > 0:
                    row["MinionDPS"] = dps
    return core, meta, [rows[n] for n in range(len(probes))]


def _eval_job(job: tuple[str, list[Any], bool]) -> tuple[dict[str, float], dict[str, Any], list[dict[str, Any]]]:
    private_cache()
    from poe2brain.pob.service import get_default_build_service
    svc = get_default_build_service()
    # the slot folder is private, so one slot is reused: creating and deleting a slot costs 1.5 s
    return eval_probes_single_engine(svc, job[0], job[1], "atlas_fp", job[2])


def eval_parallel(jobs: list[tuple[str, list[Any]]], workers: int = 6, lean: bool = False) -> list[Any]:
    """Evaluate (xml, probes) jobs in separate processes, results in the order of the jobs. POB_WORKERS=1 turns it off.
    lean = only the average hit of each probe."""
    split = [(n, members) for n, (x, p) in enumerate(jobs) for _, members in split_probes(x, p)]
    small = [(jobs[n][0], [jobs[n][1][m] for m in members], lean) for n, members in split]
    workers = min(int(os.environ.get("POB_WORKERS", workers)), len(small))
    if workers <= 1:
        done = [_eval_job(j) for j in small]
    else:
        import multiprocessing
        from concurrent.futures import ProcessPoolExecutor
        import poe2brain.pob.service  # noqa: F401  imported once here, not in every worker
        with ProcessPoolExecutor(max_workers=workers, mp_context=multiprocessing.get_context("fork")) as ex:  # spawn would rerun the calling script
            done = list(ex.map(_eval_job, small))
    out: list[Any] = [None] * len(jobs)
    for (n, members), (core, meta, rows) in zip(split, done):
        if out[n] is None:
            out[n] = (core, meta, [None] * len(jobs[n][1]))
        for m, row in zip(members, rows):
            out[n][2][m] = row
    return out


def main() -> None:
    t0 = time.time()
    ap = argparse.ArgumentParser(description="Fast recipe-driven PoB2 build runner")
    ap.add_argument("recipe", help="Path to recipe.json")
    ap.add_argument("--out", help="Write padded base64url PoB2 code to path")
    ap.add_argument("--xml-out", help="Write final PoB2 XML to path")
    ap.add_argument("--no-pob", action="store_true", help="Run pre-flight checks only (no PoB2 engine)")
    ap.add_argument("--json", action="store_true", help="Emit JSON output")
    args = ap.parse_args()

    recipe = json.loads(Path(args.recipe).read_text(encoding="utf-8"))
    base_xml = load_base_xml(recipe["base"])
    gl = GameLookup(DEFAULT_DB, DEFAULT_POB_DATA)
    warnings: list[str] = []
    errors: list[str] = []

    try:
        ref_spent, ref_points = tree_points(base_xml, gl.con)
        gl.base_links = list(group_skills(base_xml).values())
        gl.extra_points = max(0, ref_spent - ref_points)  # ascendancy bonuses the reference really has
        xml, final_slots = apply_recipe_to_xml(base_xml, recipe, gl, warnings, errors)
        req_sources = run_preflight_checks(xml, final_slots, gl, warnings, errors)

        if args.xml_out:
            Path(args.xml_out).write_text(xml, encoding="utf-8")
        if args.out:
            Path(args.out).write_text(encode_pob_code(xml), encoding="utf-8")

        result: dict[str, Any] = {
            "errors": errors,
            "warnings": warnings,
            "req_sources": {k: {"value": v[0], "source": v[1]} for k, v in req_sources.items()},
            "probes": [],
            "variants": [],
        }
        if not args.no_pob and not errors:
            probes = recipe.get("probes") or [["main", int(recipe.get("mainSocketGroup", 1))]]
            jobs: list[tuple[str, list[Any]]] = [(xml, probes)]
            plan: list[tuple[str, int | None, list[str]]] = []
            for var in recipe.get("variants") or []:
                v_warn: list[str] = []
                v_err: list[str] = []
                v_xml, v_slots = apply_recipe_to_xml(base_xml, merge_variant(recipe, var), gl, v_warn, v_err)
                run_preflight_checks(v_xml, v_slots, gl, v_warn, v_err)
                if v_err:
                    plan.append((var.get("name", "?"), None, v_err))
                    continue
                plan.append((var.get("name", "?"), len(jobs), []))
                jobs.append((v_xml, var.get("probes") or probes[:1]))
            done = eval_parallel(jobs)
            core, meta = done[0][0], done[0][1]
            probe_rows = done[0][2]
            result["core"] = core
            result["meta"] = meta
            result["probes"] = probe_rows
            base_hits = {p["label"]: damage(p) for p in probe_rows}

            # Post-flight checks
            lvl = int(meta.get("level", recipe.get("level", 1)))
            if core.get("SpiritUnreserved", 0) < 0:
                errors.append(f"[Spirit] unreserved {core.get('SpiritUnreserved'):.0f} < 0")
            for a, req in (("Str", "ReqStr"), ("Dex", "ReqDex"), ("Int", "ReqInt")):
                if core.get(a, 0) < core.get(req, 0):
                    errors.append(f"[Attr] {a} {core.get(a, 0):.0f} < {req} {core.get(req, 0):.0f}")
            if lvl >= 60:
                for rname in ("FireResist", "ColdResist", "LightningResist"):
                    if core.get(rname, 0) < 75:
                        errors.append(f"[Resist] {rname} {core.get(rname, 0):.0f}% < 75%")

            for name, part, v_errs in plan:
                if part is None:
                    result["variants"].append({"name": name, "errors": v_errs})
                    continue
                v_rows = done[part][2]
                deltas = {}
                for vp in v_rows:
                    bh = base_hits.get(vp["label"], 0.0)
                    if bh:
                        deltas[vp["label"]] = round((damage(vp) - bh) / bh * 100.0, 1)
                result["variants"].append({
                    "name": name,
                    "ehp": round(done[part][0].get("TotalEHP", 0)),
                    "probes": {vp["label"]: damage(vp) for vp in v_rows},
                    "deltas_pct": deltas,
                })
    finally:
        gl.close()

    elapsed = round(time.time() - t0, 2)
    result["elapsed_s"] = elapsed

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        if errors:
            raise SystemExit(1)
        return

    # Concise <=30-line output
    lines: list[str] = []
    if result.get("core"):
        c = result["core"]
        m = result["meta"]
        lines.append(
            f"OK {m['class']}/{m['asc']} L{m['level']} | EHP {c.get('TotalEHP',0):,.0f} | "
            f"Life {c.get('Life',0):,.0f} ES {c.get('EnergyShield',0):,.0f} Mana {c.get('Mana',0):,.0f} | "
            f"Spirit {c.get('Spirit',0)-c.get('SpiritUnreserved',0):.0f}/{c.get('Spirit',0):.0f} | {elapsed}s"
        )
        lines.append(
            f"Res F/C/L/Ch: {c.get('FireResist',0):.0f}/{c.get('ColdResist',0):.0f}/{c.get('LightningResist',0):.0f}/{c.get('ChaosResist',0):.0f} | "
            f"Attr S/D/I: {c.get('Str',0):.0f}/{c.get('ReqStr',0):.0f} {c.get('Dex',0):.0f}/{c.get('ReqDex',0):.0f} {c.get('Int',0):.0f}/{c.get('ReqInt',0):.0f} | "
            f"MaxHit P/Ch: {c.get('PhysicalMaximumHitTaken',0):,.0f}/{c.get('ChaosMaximumHitTaken',0):,.0f}"
        )
    if result.get("req_sources"):
        rs = result["req_sources"]
        lines.append(
            f"ReqSrc: STR {rs['str']['value']} ({rs['str']['source']}) | "
            f"DEX {rs['dex']['value']} ({rs['dex']['source']}) | "
            f"INT {rs['int']['value']} ({rs['int']['source']})"
        )
    def dot(p: dict[str, Any]) -> str:
        return f"DoT={p['TotalDotDPS']:,.0f}/s (Ignite {p.get('IgniteDPS', 0):,.0f}) " if p.get("TotalDotDPS", 0) > 1000 else ""

    for p in result["probes"][:10]:
        flag = f" [{p['flag']}]" if p.get("flag") else ""
        lines.append(
            f"  probe {p['label']:<8} G{p['group']:<2} {p['skill']:<20} avg={p.get('AverageDamage',0):>10,.0f} {dot(p)}"
            f"{'minion=' + format(p['MinionDPS'], ',.0f') + '/s each ' if p.get('MinionDPS') else ''}crit={p.get('CritChance',0):>4.1f}% cd={p.get('Cooldown',0):.2f}s{flag}"
        )
    for v in result["variants"][:20]:
        if v.get("errors"):
            lines.append(f"  var {v['name']}: ERR {v['errors'][0]}")
        else:
            ds = " ".join(f"{k}:{val:+.1f}%" for k, val in v["deltas_pct"].items())
            lines.append(f"  var {v['name']:<18} EHP={v['ehp']:>7,} {ds}")
    for w in warnings[:6]:
        lines.append(f"WARN: {w}")
    for e in errors[:10]:
        lines.append(f"ERROR: {e}")
    if not lines:
        lines.append(f"PRE-FLIGHT OK (no PoB run, {elapsed}s)")
    print("\n".join(lines[:30]))
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
