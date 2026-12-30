#!/usr/bin/env python3
"""Turn the reference player of a dossier into an affordable starter build for fast_pob.py.

  ../../poe2brain/.venv/bin/python scripts/starter_recipe.py <card-id> [--tiers 2] [--level 92]
Needs .dossier/<card-id>/ref.xml and facts.json from full_dossier.py. Writes .dossier/<card-id>/recipe.json.

What it does: every rare mod is lowered by --tiers tiers; uniques above 20 div become a plain rare; expensive runes
become Greater ones; dead support links are removed; unused leaf nodes are dropped to reach --level; then missing
Resistances and attributes are filled into FREE suffix places (never above 3 prefixes and 3 suffixes).
The result is a starting point to review, not a finished decision."""
import argparse, html, json, re, sqlite3, sys
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import fast_pob as fp

ap = argparse.ArgumentParser(); ap.add_argument("id"); ap.add_argument("--tiers", type=int, default=2); ap.add_argument("--level", type=int, default=92)
A = ap.parse_args(); D = fp.ROOT / ".dossier" / A.id; xml = (D / "ref.xml").read_text(); F = json.loads((D / "facts.json").read_text())
db = sqlite3.connect(f"file:{fp.DEFAULT_DB}?mode=ro", uri=True); db.row_factory = sqlite3.Row; notes = []
MODS = {}
for r in db.execute("select mod_id,affix_side,stat_text,required_level from mod_tiers where stat_text is not null"): MODS.setdefault(r["mod_id"], r)
price = F["prices"]; costly = 60  # ex


def lower(mid, side):
    m = re.match(r"(.*?)(\d+)(_*)$", mid)
    if not m: return MODS.get(mid)
    for n in range(max(1, int(m[2]) - A.tiers), int(m[2]) + 1):
        for s in (m[3], "", "_"):
            if m[1] + str(n) + s in MODS: return MODS[m[1] + str(n) + s]
    return None


BELT_CHARMS = max(0, min(3, len(re.findall(r'<Slot (?=[^>]*active="true")(?=[^>]*name="Charm )[^>]*itemId="[1-9]', xml)) - 1))
items = dict(re.findall(r'(?s)<Item id="(\d+)"[^>]*>(.*?)</Item>', xml)); recipe_items, jewels = {}, {}


def rare(body, slot):
    L = [html.unescape(x.strip()) for x in re.sub(r"<[^>]*>", "", body).splitlines() if x.strip()]
    kind = L[0].split(": ")[-1]
    if kind == "UNIQUE":
        if L[1] in F["over"]:
            notes.append(f"{slot}: {L[1]} is over 20 div, replaced by a plain rare")
            base = L[2]; return {"base": base, "prefixes": ["+110 to maximum Life"], "suffixes": [], **({"charmSlots": BELT_CHARMS} if slot == "Belt" else {})}
        return "keep"
    if kind != "RARE": return "keep"
    o = {"base": L[2], "prefixes": [], "suffixes": []}
    for x in L:
        m = re.match(r"(Prefix|Suffix): (?:\{[^}]*\})*(\w+)$", x)
        if not m or m[2] == "None": continue
        r = lower(m[2], m[1])
        if m[2] in MODS and "to Spirit" in (MODS[m[2]]["stat_text"] or ""): r = MODS[m[2]]
        if not r or not r["stat_text"]: notes.append(f"{slot}: mod {m[2]} not in mod_tiers, left out"); continue
        o["prefixes" if m[1] == "Prefix" else "suffixes"].append(fp.mid_roll_mod(r["stat_text"].replace("\n", "; ") if "\n" not in r["stat_text"] else r["stat_text"]))
    q = next((int(x[9:]) for x in L if re.match(r"Quality: \d+$", x)), 0)
    if q: o["quality"] = min(q, 20)
    ru = []
    for x in L:
        if x.startswith("Rune: ") and x != "Rune: None":
            n = x[6:]; g = n.replace("Perfect ", "Greater ")
            if price.get(n, 0) > costly:
                if g != n and db.execute("select 1 from augments where name=?", (g,)).fetchone(): ru.append(g)
                else: notes.append(f"{slot}: rune {n} ({price[n]:.0f} ex) left out")
            else: ru.append(n)
    if ru: o["runes"] = ru
    ch = next((int(m[1] or m[2]) for x in L if (m := re.search(r"Has (\d) Charm Slot|Charm Slots: (\d)", x))), None)
    if slot == "Belt" and ch is not None: o["charmSlots"] = ch
    an = next((re.sub(r"\{[^}]*\}", "", x) for x in L if "Allocates " in x), None)
    if an: o["enchant"] = an
    return o


for m in re.finditer(r'<Slot [^>]*?itemId="([1-9]\d*)"[^>]*?name="([^"]*)"', (re.search(r"(?s)<ItemSet .*?</ItemSet>", xml) or [xml])[0]):
    s = html.unescape(m[2])
    if s.startswith(("Flask", "Charm")):  # unique flasks and charms of the reference do not belong to a starter
        L = [x.strip() for x in html.unescape(items.get(m[1], "")).strip().split("\n")]
        if L[0].endswith("UNIQUE") and price.get(L[1], 0) > 20:
            recipe_items[s] = {"normal": L[2]}; notes.append(f"{s}: {L[1]} ({price[L[1]]:.0f} ex) replaced by an ordinary {L[2]}")
    elif not s.startswith(("Flask", "Charm")) and "Jewel" not in s and m[1] in items: recipe_items[s] = rare(items[m[1]], s)
    elif "Jewel" in s: recipe_items[s] = "remove"
for i, n in re.findall(r'<Socket itemId="([1-9]\d*)" nodeId="(\d+)"', xml):
    if i in items: jewels[n] = rare(items[i], f"jewel:{n}")

# leaves of the tree to drop
N = {str(r["node_id"]): r for r in db.execute("select node_id,name,is_notable,is_keystone,is_ascendancy,is_jewel_socket,is_class_start,connections_json from passive_nodes")}
taken = set((re.search(r'<Spec [^>]*?nodes="([^"]*)"', xml) or [0, ""])[1].split(",")); wset = {n for v in re.findall(r'<WeaponSet\d nodes="([^"]*)"', xml) for n in v.split(",")}
adj = defaultdict(set)
for i in N:
    for j in json.loads(N[i]["connections_json"] or "[]"): adj[i].add(str(j)); adj[str(j)].add(i)
attr = {n for v in re.findall(r'(?:dex|int|str)Nodes="([^"]*)"', xml) for n in v.split(",")}
spent, points = fp.tree_points(xml, db); extra = max(0, spent - points); drop = []; need = max(0, spent - extra - (A.level + 24))


def branches(left):
    """Whole branches from a leaf inwards that can go: no weapon set points, jewels, keystones or class nodes."""
    out = []
    bad = lambda i: i in wset or i in jewels or any(N[i][k] for k in ("is_keystone", "is_ascendancy", "is_jewel_socket", "is_class_start"))
    for i in sorted(left & set(N)):
        ch, cur = [], i
        while not bad(cur) and len(adj[cur] & (left - set(ch))) == 1 and len(ch) < 8:
            ch.append(cur); cur = next(iter(adj[cur] & (left - set(ch))))
        if ch: out.append(ch)
    return out


while len(drop) < need:
    left = taken - set(drop); rest = need - len(drop)
    # cut a prefix of a branch: few notables lost per point, attribute nodes last
    c = [ch[:k] for ch in branches(left) for k in range(1, min(rest, len(ch)) + 1)]
    if not c: notes.append(f"tree is {rest} points over the limit of level {A.level}: choose dropNodes by hand"); break
    c.sort(key=lambda ch: (sum(bool(N[i]["is_notable"]) for i in ch) / len(ch), sum(i in attr for i in ch), -len(ch), ch)); drop += c[0]
    names = [N[i]["name"] for i in c[0] if N[i]["is_notable"]]
    if names: notes.append(f"dropped the branch of {', '.join(names)} ({len(c[0])} points) for level {A.level}: compare other branches as variants")

hits = sorted(F["hits"], reverse=True); own = [h for h in hits if any(h[2].startswith(n) for n in F.get("names", []))]
top = (own or hits or [[0, 1, "main", [], "12"]])[0]; hits = (own[:4] + [h for h in hits if h not in own])[:6]  # the card's own skill first, then the biggest hits
def named(s): return any(n in items.get(m, "") for n in F.get("names", []) for m in [dict((html.unescape(b), a) for a, b in re.findall(r'itemId="([1-9]\d*)"[^>]*? name="([^"]*)"', xml)).get(s, "")])
ws = (re.search(r'<Items [^>]*weaponSet="(\d)"', xml) or [0, "1"])[1]
if top[4] in ("1", "2"): ws = top[4]
elif named("Weapon 1 Swap") and not named("Weapon 1"): ws = "2"
elif named("Weapon 1") and not named("Weapon 1 Swap"): ws = "1"
elif "Trap" in top[2] and "Trap" in str(recipe_items.get("Weapon 1 Swap")): ws = "2"
cfg = [n for n in re.findall(r'<Input boolean="true" name="([^"]*)"', xml)]
if F["frozen"] and "conditionEnemyFrozen" not in cfg: cfg.append("conditionEnemyFrozen")
R = {"base": str(D / "ref.xml"), "level": min(A.level, int(F["level"])), "weaponSet": int(ws), "mainSocketGroup": top[1], "config": cfg, "dropNodes": drop, "gemLevelCap": 19,
     "skillEdits": [],
     "items": recipe_items, "jewels": jewels, "probes": [[h[2][:24], h[1], h[3]] for h in hits] or [["main", 1]], "variants": []}

# engine: fill resistances and attributes
fp.private_cache()
from poe2brain.pob.service import get_default_build_service
svc = get_default_build_service(); gl = fp.GameLookup(fp.DEFAULT_DB, fp.DEFAULT_POB_DATA); gl.extra_points = extra; gl.base_links = list(fp.group_skills(xml).values())
ORDER = ["Belt", "Ring 1", "Ring 2", "Boots", "Gloves", "Helmet", "Body Armour", "Amulet"]
ARMOUR = ["Body Armour", "Helmet", "Gloves", "Boots"]
RUNE = {"Fire": "Greater Desert Rune", "Cold": "Greater Glacial Rune", "Lightning": "Greater Storm Rune", "Strength": "Greater Robust Rune", "Dexterity": "Greater Adept Rune", "Intelligence": "Greater Resolve Rune"}
WEAK = ["Rarity", "per Enemy Killed", "Life per", "Mana per", "Mana Regeneration", "Life Regeneration", "Stun", "Light Radius", "Thorns", "Accuracy", "Attack Speed", "Critical", "Deflection"]


def put(kind, miss, res):
    """Fill one gap: free suffix, then a rune in armour, then replace the weakest suffix. Returns what is still missing."""
    key, line, val = (f"to {kind} Resistance", f"+33% to {kind} Resistance", 33) if res else (f"to {kind}", f"+26 to {kind}", 26)
    rv = 18 if res else 12
    rare_ = [(s, recipe_items[s]) for s in ORDER if isinstance(recipe_items.get(s), dict)]
    for s, o in rare_:
        if miss > 0 and len(o["suffixes"]) < 3 and not any(key in x for x in o["suffixes"]): o["suffixes"].append(line); miss -= val
    for s in ARMOUR:
        o = recipe_items.get(s)
        for n, ru in enumerate(o.get("runes", []) if isinstance(o, dict) else []):
            if miss > 0 and "Iron Rune" in ru: o["runes"][n] = RUNE[kind]; miss -= rv; notes.append(f"{s}: Iron Rune replaced by {RUNE[kind]}")
    for w_ in WEAK:
        for s, o in rare_:
            for n, x in enumerate(o["suffixes"]):
                if miss > 0 and w_ in x and not any(key in y for y in o["suffixes"]):
                    notes.append(f"{s}: suffix '{x}' replaced by '{line}'"); o["suffixes"][n] = line; miss -= val
    return miss


for step in range(3):
    w, e = [], []; x, sl = fp.apply_recipe_to_xml(xml, R, gl, w, e); fp.run_preflight_checks(x, sl, gl, w, e)
    core, meta, _ = fp.eval_probes_single_engine(svc, x, [["x", R["mainSocketGroup"]]], "atlas_fp", lean=True)
    gaps = [(k, 75 - core.get(k + "Resist", 0), True) for k in ("Fire", "Cold", "Lightning")] + [(n, core.get("Req" + k, 0) - core.get(k, 0), False) for k, n in (("Str", "Strength"), ("Dex", "Dexterity"), ("Int", "Intelligence"))]
    gaps = [g for g in gaps if g[1] > 0]
    if not gaps or step == 2:
        notes += [f"{k} still short by {m:.0f}, fix by hand" for k, m, _ in gaps]; break
    for k, m, res in sorted(gaps, key=lambda g: -g[1]): put(k, m, res)
gl.close()
if core.get("SpiritUnreserved", 0) < 0: notes.append(f"Spirit overspent by {-core['SpiritUnreserved']:.0f}: disable a buff (skillEdits op disable) or add Spirit")
notes += [f"preflight: {z}" for z in e + w]
(D / "recipe.json").write_text(json.dumps(R, ensure_ascii=False, indent=1))
print(f"## AUTO STARTER (.dossier/{A.id}/recipe.json, for fast_pob.py; review it, every value can be changed)")
print(f"- L{R['level']}, EHP {core.get('TotalEHP', 0):,.0f}, Life {core.get('Life', 0):.0f}, ES {core.get('EnergyShield', 0):.0f}, Fire/Cold/Lightning/Chaos {'/'.join(str(int(core.get(k + 'Resist', 0))) for k in ('Fire', 'Cold', 'Lightning', 'Chaos'))}, Str/Dex/Int {'/'.join(f'{core.get(k, 0):.0f} of {core.get('Req' + k, 0):.0f}' for k in ('Str', 'Dex', 'Int'))}, Spirit free {core.get('SpiritUnreserved', 0):.0f}")
print(f"- rare mods are {A.tiers} tiers below the reference, dropped nodes: {', '.join(N[i]['name'] or i for i in drop) or 'none'}")
for n in dict.fromkeys(notes): print("- " + n)
