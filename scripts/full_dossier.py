#!/usr/bin/env python3
"""One-call fact sheet for turning a build card into a `full` guide. Read-only.

Run with the engine's Python, from the build_atlas root:
  ../../poe2brain/.venv/bin/python scripts/full_dossier.py <card-id> [--no-pob] [--ref CHARACTER] [--limit 16000]

Prints at most --limit characters. Most important first: traps, reference player, skills, items, tree, support options.
Also writes .dossier/<card-id>/ref.xml (decoded PoB2 build of the reference player), a base for the starter build.
Environment: POE2BRAIN_DB, POE2BRAIN_CACHE (same as sync_entities.py)."""
import argparse, base64, collections, glob, html, json, os, re, sqlite3, sys, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = Path(os.environ.get("POE2BRAIN_DB", ROOT.parents[1] / "poe2brain/data/poe2.sqlite"))
CACHE = Path(os.environ.get("POE2BRAIN_CACHE", Path.home() / ".cache/poe2brain"))
LUA = Path.home() / ".cache/poe2brain/pob2/PathOfBuilding-PoE2/src/Data/Skills"


def ro(p):
    c = sqlite3.connect(f"file:{p}?mode=ro", uri=True); c.row_factory = sqlite3.Row; return c


def J(s, d=None):
    try: return json.loads(s) if s else (d if d is not None else [])
    except ValueError: return d if d is not None else []


def cut(s, n):
    s = re.sub(r"\s+", " ", str(s)).strip(); return s if len(s) <= n else s[: n - 1] + "…"


def decode(code):
    code = code.strip().replace("-", "+").replace("_", "/")
    return zlib.decompress(base64.b64decode(code + "=" * (-len(code) % 4))).decode()


def roll(line):
    """`{range:0.5}(10-20)% x` -> `15% x`; removes PoB2 tags."""
    m = re.search(r"\{range:([\d.]+)\}", line); r = float(m[1]) if m else 0.5
    line = re.sub(r"\{[^}]*\}", "", line)
    return re.sub(r"\((-?[\d.]+)-(-?[\d.]+)\)", lambda k: f"{float(k[1]) + (float(k[2]) - float(k[1])) * r:.0f}" if abs(float(k[2])) >= 3 else k[0], line)


def limits(stat_sets, desc=""):
    """Drawbacks that the plain stat text of a gem hides: behaviour flags and restricting words of the description."""
    f = [z.replace("_", " ") for ss in stat_sets for z in ss.get("stats") or [] if isinstance(z, str) and re.search(r"cannot|never_|_only_|no_longer|disable|prevent", z) and not re.search(r"cannot_be_reflected|not_removed", z)]
    d = [s for s in re.split(r"(?<=\.)\s", desc or "") if re.search(r"prevent|cannot|can't|instead|no longer|but ", s)]
    return " LIMIT: " + cut("; ".join(d or f), 190) if d or f else ""


ap = argparse.ArgumentParser(); ap.add_argument("id"); ap.add_argument("--no-pob", action="store_true"); ap.add_argument("--ref"); ap.add_argument("--limit", type=int, default=22000)
A = ap.parse_args()
card_file = next(iter(glob.glob(str(ROOT / f"data/packs/*/builds/{A.id}.json"))), None) or sys.exit(f"no card {A.id}")
card = json.loads(Path(card_file).read_text()); db = ro(DB)
names = list(dict.fromkeys((card.get("entities") or []) + (card.get("keyUniques") or []) + re.findall(r"\[\[([^\[\]\"]+)\]\]", json.dumps(card, ensure_ascii=False))))
SEC = []  # (priority to drop, title, lines); lower number is dropped later


def sec(pr, title, lines):
    lines = [l for l in lines if l]
    if lines: SEC.append([pr, title, lines])


def mentions(n, s):
    return re.search(r"(?<![\w'-])" + re.escape(n) + r"(?![\w-]| [A-Z][a-z]+ (?:Support|Skill)|s? Nova)", s) is not None


ONE = re.compile(r"^[A-Z][a-z]+$")  # one-word names are often ordinary words: accept them only as the subject of a line
def about(n, s):
    if not ONE.match(n): return mentions(n, s)
    return re.match(r"(The )?[\"“]?" + re.escape(n) + r"[\"”]?( Support| Skill| notable| Gem|:| now| no longer| has)", s) is not None


# ---------- reference player
bdb = ro(CACHE / "builds.sqlite") if (CACHE / "builds.sqlite").is_file() else None
asc = card.get("ascendancies") or []; ref = None; sample = []
if bdb:
    q = "select * from builds where ascendancy_name in (%s)" % ",".join("?" * len(asc)) if asc else "select * from builds"
    linked = {__import__("urllib.parse").parse.unquote(l["url"].rstrip("/").split("/")[-1]).lower() for l in card.get("referenceLinks") or [] if l.get("kind") == "ninja"}
    rows = []
    for r in bdb.execute(q, asc):
        blob = " ".join(str(r[k]) for k in ("active_skills_json", "support_gems_json", "unique_items_json", "passive_notables_json", "ascendancy_notables_json"))
        hit = sum(1 for n in names if f'"{n}"' in blob); key = sum(1 for n in (card.get('keyUniques') or []) if f'"{n}"' in str(r['unique_items_json']))
        rows.append((r["character"].lower() == (A.ref or "").lower(), r["character"].lower() in linked, hit + 4 * key, r, key))
    rows.sort(key=lambda t: t[:3], reverse=True)
    if rows and (rows[0][0] or rows[0][1] or rows[0][2] >= 5): ref = rows[0][3]
    modes = collections.Counter((r[3]["ascendancy_name"], r[3]["mode"]) for r in rows)
    sample.append("sample: " + (", ".join(f"{a} {m} n={n}" for (a, m), n in modes.items()) or "no players of this ascendancy") + " (tiny sample, never proof of rarity)")
    for _, _, h, r, key in rows[:4]:
        sample.append(f"{r['character']} L{r['level']} {r['mode']}: main in DB `{r['main_skill']}`, match score {h}, wears {key} of the card's key uniques, EHP {r['total_ehp']:.0f}, life {r['life']:.0f}, ES {r['energy_shield']:.0f}, spirit {r['spirit']}, chase {J(r['t0_chase_uniques_json'])}, {r['ninja_url']}")

xml = ""
if ref is not None and ref["pob_code"]:
    xml = decode(ref["pob_code"]); out = ROOT / ".dossier" / A.id; out.mkdir(parents=True, exist_ok=True); (out / "ref.xml").write_text(xml)
own = ROOT / f"data/pob/{A.id}.txt"
if not xml and own.is_file(): xml = decode(own.read_text())

# ---------- gems and skills
gem = {}
for r in db.execute("select * from gems where is_live_poe2=1 order by gem_kind"): gem.setdefault(r["name"], r)
eff = collections.defaultdict(list)
for r in db.execute("select g.gem_name,g.is_support_gem,m.* from gem_granted_effects g join skill_mechanics m using(skill_id) where g.is_live_poe2=1 order by g.effect_order"): eff[r["gem_name"]].append(r)
for r in db.execute("select name gem_name,0 is_support_gem,* from skill_mechanics where skill_id like '%Player'"):
    if not eff[r["gem_name"]]: eff[r["gem_name"]].append(r)
unobtainable = {r[0] for r in db.execute("select distinct gem_name from gem_granted_effects where is_live_poe2=0")}

groups = []  # (index, active gems, supports, sets, source)
for i, m in enumerate(re.finditer(r"(<Skill [^>]*>)(.*?)</Skill>", xml, re.S), 1):
    act, sup = [], []
    for g in re.finditer(r"<Gem [^>]*>", m[2]):
        if 'enabled="false"' in g[0]: continue
        n = html.unescape(re.search(r'nameSpec="([^"]*)"', g[0])[1]); lv = re.search(r' level="(\d+)"', g[0])
        (sup if (n in gem and "support" in gem[n]["gem_kind"]) or 'gemId="Metadata/Items/Gems/SupportGem' in g[0] else act).append((n, int(lv[1]) if lv else 1, g[0]))
    s = [k for k in "12" if f'set{k}="true"' in m[1]]
    src = (re.search(r'source="([^"]*)"', m[1]) or [0, ""])[1]
    if act and (src != "Default Attack" or act[0][0] in names): groups.append((i, act, sup, "".join(s), (re.search(r'source="([^"]*)"', m[1]) or [0, ""])[1]))
skills = list(dict.fromkeys([a[0] for g in groups for a in g[1]] + [n for n in names if n in gem and "support" not in gem[n]["gem_kind"]]))

# ---------- items
items = {}
for m in re.finditer(r'<Item id="(\d+)"[^>]*>(.*?)</Item>', xml, re.S):
    t = [html.unescape(l.strip()) for l in re.sub(r"<[^>]*>", "", m[2]).splitlines() if l.strip()]
    rar = t[0].split(": ")[-1]; title = t[1]; base = t[2] if rar in ("RARE", "UNIQUE") else t[1]
    k = next((i for i, l in enumerate(t) if l.startswith("Implicits:")), 1)
    items[m[1]] = {"rar": rar, "name": title, "base": base, "runes": [l[6:] for l in t if l.startswith("Rune: ") and l != "Rune: None"], "mods": [(l, roll(l)) for l in t[k + 1:] if not l.startswith(("Corrupted", "Catalyst"))]}
slots = {html.unescape(b): a for a, b in re.findall(r'itemId="([1-9]\d*)"[^>]*? name="([^"]*)"', (re.search(r"<ItemSet .*?</ItemSet>", xml, re.S) or [xml])[0])}
jewels = re.findall(r'<Socket [^>]*itemId="([1-9]\d*)"', xml)
bases = {r["name"]: r for r in db.execute("select * from base_items")}
uniq = {r["name"]: r for r in db.execute("select * from uniques")}

# ---------- tree
N = {str(r["node_id"]): r for r in db.execute("select * from passive_nodes")}; adj = collections.defaultdict(set)
for i, r in N.items():
    for j in J(r["connections_json"]): adj[i].add(str(j)); adj[str(j)].add(i)
start = {next(str(r[k]) for k in ("class_name", "name", "class") if k in r.keys()): str(r["start_node_id"]) for r in db.execute("select * from passive_tree_classes")}
cls = (card.get("classes") or [""])[0]; dist = {}
if start.get(cls):
    q = collections.deque([start[cls]]); dist[start[cls]] = 0
    while q:
        x = q.popleft()
        for y in adj[x]:
            if y in N and y not in dist and not N[y]["is_ascendancy"]: dist[y] = dist[x] + 1; q.append(y)
spec = re.search(r'<Spec [^>]*?nodes="([^"]*)"', xml); taken = set(spec[1].split(",")) if spec else set()
wset = {n: k for k, v in re.findall(r'<WeaponSet(\d) nodes="([^"]*)"', xml) for n in v.split(",")}
byname = collections.defaultdict(list)
for i, r in N.items():
    if r["is_notable"] or r["is_keystone"]: byname[r["name"]].append(i)
over = {}
for e_, n_ in re.findall(r'<VariantOverride effectId="(\d+)" nodeId="(\d+)"', xml):
    o_ = J(N[n_]["options_json"], {}).get(e_) if n_ in N else None
    if o_: over[n_] = o_["name"]
notab = [i for i in taken if i in N and (N[i]["is_notable"] or N[i]["is_keystone"])]
extra = [i for n in names for i in byname.get(n, []) if i not in taken]

# ---------- 1. traps
T = []
def weapon_classes(k):
    o = []
    for s in ([f"Weapon {i}" for i in (1, 2)] if k == "1" else [f"Weapon {i} Swap" for i in (1, 2)]):
        if s in slots: b = bases.get(items[slots[s]]["base"]); o.append((s, items[slots[s]], b["item_class"] if b else "?", J(b["tags_json"]) if b else []))
    return o
W = {k: weapon_classes(k) for k in "12"}
lua = "\n".join(p.read_text() for p in LUA.glob("act_*.lua")) + ("\n" + (LUA / "other.lua").read_text() if (LUA / "other.lua").is_file() else "") if LUA.is_dir() else ""
def lua_weapons(sid):
    i = lua.find(f'skills["{sid}"]'); j = lua.find("\nskills[", i + 5)
    m = re.search(r"weaponTypes = \{(.*?)\}", lua[i:j], re.S) if i >= 0 else None
    return re.findall(r'\["([^"]+)"\]', m[1]) if m else []
if W["1"] and W["2"]: T.append("TWO WEAPON SETS: " + " | ".join(f"set {k}: " + " + ".join(f"{x[1]['name']} ({x[1]['base']}, {x[2]})" for x in W[k]) for k in "12") + ". A two-hand weapon cannot share a set with a shield. Item stats of a set count only while it is active.")
for i, act, sup, st, src in groups:
    if len(act) > 1 and act[0][0] != "Blasphemy": continue  # skills socketed in a meta or minion gem use their own weapon rules
    for n, *_ in act:
        bad = []
        for e in eff.get(n, [])[:1]:
            w = lua_weapons(e["skill_id"])
            for k in "12":
                cl = [x[2] for x in W[k] if "Shield" not in x[2] and x[2] not in ("Focus", "Quiver")]
                norm = lambda s: s.lower().replace("hand ", "hand").replace("one ", "one").replace("two ", "two").rstrip("s")
                if w and not {"Targe", "Buckler"} & set(w) and cl and not any(norm(c) in {norm(v) for v in w} or any(norm(v) in norm(c) for v in w) for c in cl): bad.append(f"set {k} ({cl[0]})")
        if bad: T.append(f"`{n}` does not work with the weapon of {' or '.join(bad)}; allowed: {cut(', '.join(w), 90)}" + (". Check the reference: neither set fits" if len(bad) == 2 else ""))
matcher = None
try:
    from poe2brain.knowledge.service import KnowledgeService
except Exception: KnowledgeService = None
support_ok = {}
def supports(n):
    if n in support_ok: return support_ok[n]
    try:
        from poe2brain.knowledge import support_matcher as sm
        from types import SimpleNamespace
        r = sm.match_supports_for_skill(SimpleNamespace(ensure_db=lambda: DB), n)
        support_ok[n] = {s.name: s for s in r.supports}
    except Exception as ex: support_ok[n] = None; ERR.add(f"support check failed for {n}: {cut(ex, 80)}")
    return support_ok[n]
ERR = set()
dead = {}
for i, act, sup, st, src in groups:
    for n in {a[0] for a in act}:
        ok = supports(n) if sup else {}
        if ok is None: continue
        for s in sup:
            if s[0] not in ok: dead.setdefault(s[0], []).append((n, len(act)))
for s, l in dead.items():
    ks = [n for n, _ in l]
    grp_ok = any(s in (supports(a[0]) or {}) for g in groups if any(x[0] == s for x in g[2]) for a in g[1])
    if not grp_ok: T.append(f"DEAD LINK on the reference player: `{s}` does not support `{ks[0]}`. Do not copy it.")
seen_names = list(dict.fromkeys(names + skills + [s[0] for g in groups for s in g[2]] + [N[i]["name"] for i in notab]))
ov = J((ROOT / "data/entity_overrides.json").read_text(), {})
for n in seen_names:
    if n in ov: T.append(f"PATCH OVERRIDE {n}: " + cut("; ".join(ov[n].get("lines") or []), 220))
for i in notab + extra:
    s = " ".join(J(N[i]["stats_json"]))
    if re.search(r"You have no |Maximum Life is 1\b|You cannot (?!be )|You can't|Skills cannot|disabled", s) and (i in taken or N[i]["is_keystone"]): T.append(f"node {N[i]['name']} ({'taken' if i in taken else 'in card'}): {cut(s, 170)}")
near = [N[i] for i in dist if N[i]["is_keystone"] and dist[i] <= 16 and re.search(r"You have no |Maximum Life is 1", " ".join(J(N[i]["stats_json"])))]
if near: T.append("close keystones that remove something: " + "; ".join(f"{r['name']} d={dist[str(r['node_id'])]}: {cut(' '.join(J(r['stats_json'])), 90)}" for r in near[:4]))
chase = J(ref["t0_chase_uniques_json"]) if ref is not None else []
if chase: T.append(f"The reference player wears {', '.join(chase)}: its DPS and EHP do not prove an affordable starter")
ku = card.get("keyUniques") or []
if ref is not None and ku and not any(f'"{n}"' in str(ref["unique_items_json"]) for n in ku): T.append(f"The reference player wears NONE of the card's key uniques ({', '.join(ku[:5])}): use it for skills and tree only, not as proof of the combo")
if xml:
    sp = []
    for g in groups:
        for n, *_ in g[1]:
            v = next((e["spirit_res_l20"] for e in eff.get(n, []) if e["spirit_res_l20"]), 0) or (60 * (len(g[1]) - 1) if n == "Blasphemy" else 0)
            if v: sp.append(f"{n} {v:g}" + (f" (only set {g[3]})" if len(g[3]) == 1 else ""))
    if sp: T.append(f"Spirit on the reference: base cost {' + '.join(sp)}, before supports and reservation efficiency" + (f"; its pool is {ref['spirit']}" if ref is not None else "") + ". Check the real sum in eval-xml")
belt = items.get(slots.get("Belt")); nch = sum(1 for s in slots if s.startswith("Charm"))
if nch: T.append(f"{nch} charms worn; belt gives: " + (cut("; ".join(m for _, m in belt["mods"] if "Charm" in m), 80) or "no Charm Slot line" if belt else "no belt") + ". A cheaper belt may hold fewer")
for n in skills:
    for e in eff.get(n, [])[:3]:
        caps = [(x.get("gem_level"), v) for x in J(e["level_scaling_json"]) for k, v in (x.get("stats") or {}).items() if re.search(r"targets_above_level|enemies_of_level_higher_than", k)]
        good = next((l for l, v in caps if not v or v >= 82), None)
        if caps and good: T.append(f"ENEMY LEVEL LIMIT {n}: at gem level {good - 1} its effect stops at enemy level {dict(caps).get(good - 1)}; use gem level {good}+ in endgame (map monsters reach level 82), and plan the attributes for it"); break
sec(0, "TRAPS (read first)", T)

P = []; done = set()
nf = CACHE / "patch_feed/notes.sqlite"
if nf.is_file():
    nd = ro(nf)
    for n in seen_names:
        if n in asc or n in (card.get("classes") or []) or len(n) < 5: continue
        for r in nd.execute("select patch,body from changes where patch like '1.%' and instr(body,?)>0", (n,)):
            if "granted by the Advanced Thaumaturgy" in r["body"] and "Gemling Legionnaire" not in asc: continue  # alternate quality of one ascendancy, not the gem
            if "mods found on Prospero's Coin" in r["body"] and n != "Prospero's Coin": continue  # the notable's own numbers did not change
            tail = r["body"].split(" > "); b = tail[-1]
            if not about(n, b):
                if len(tail) < 2 or not (about(n, tail[-2]) or tail[-2].rstrip(".").endswith(": " + n) or tail[-2] == n): continue
                b = " > ".join(tail[-2:])
            if len(b) > 60 and any(b in z for z in done): continue
            if b in done or re.search(r"New (Skill|Support|Class)|Fixed a|^Reworked Unique item: [^>]*$", b): continue
            done.add(b); P.append((r["patch"], f"[{r['patch']}] {cut(b, 230)}"))
for r in db.execute("select name,patch,summary from patch_1_0_deltas"):
    if r["name"] in seen_names and not any(about(r["name"], p[1].split("] ", 1)[-1]) for p in P): P.append(("0", f"[{r['patch']}] {r['name']}: {cut(r['summary'], 160)}"))
P.sort(key=lambda t: t[0], reverse=True)
sec(1, "PATCH CHANGES for things in this build", [p[1] for p in P[:14]])

# ---------- 2. reference
R = list(sample)
if ref is not None:
    m = re.search(r'mainSocketGroup="(\d+)"', xml); g = next((g for g in groups if m and g[0] == int(m[1])), None)
    if g: R.append(f"REFERENCE = {ref['character']}. Its stored DPS {ref['total_dps']:.0f} is for `{g[1][0][0]}` (selected group {g[0]})" + (f", NOT for `{ref['main_skill']}`" if g[1][0][0] != ref["main_skill"] else "") + ". Attack speed is not a trap/trigger rate: do not quote it as DPS of a cooldown or triggered skill.")
    for i, act, sup, st, src in groups:
        R.append(f"g{i} {' + '.join(f'{a} L{l}' for a, l, _ in act)}" + (f" <- {', '.join(s[0] for s in sup)}" if sup else "") + (f" [only set {st}]" if st in ("1", "2") else "") + (f" [granted by {('node ' + N[src[5:]]['name']) if src.startswith('Tree:') and src[5:] in N else src}]" if src else ""))
sec(1, "REFERENCE PLAYER", R[:5] + sorted(R[5:], key=lambda x: 0 if ref is not None and (x.startswith("REFERENCE =") or f" {ref['main_skill']} L" in x) else 1))
I = []
def show(slot, it):
    if it["rar"] == "UNIQUE": return f"{slot}: {it['name']} (unique)" + (f"; {', '.join(m for l, m in it['mods'] if 'Legacy' in m or 'desecrated' in l)}" if it["name"] in ("Heart of the Well", "Mageblood") else "")
    ms = []
    for l, m in it["mods"]:
        if "{rune}" in l and "Bonded" in l or m.startswith("ModRange"): continue
        ms.append(("*" if "{crafted}" in l else "") + m)
    return f"{slot}: {it['base']} | {'; '.join(ms)}" + (f" | runes {', '.join(collections.Counter(it['runes']))}" if it["runes"] else "")
for s, i in slots.items():
    if i in items and items[i]["rar"] != "UNIQUE" and not s.startswith("Flask") and not s.startswith("Charm"): I.append(cut(show(s, items[i]), 270))
crafted = {}
for i in jewels:
    if i in items:
        I.append(cut(show("Jewel", items[i]), 190))
        for l, m in items[i]["mods"]:
            if "{crafted}" in l: crafted[re.sub(r"[\d.]+", "%", m)] = m
for r in db.execute("select distinct currency_name,stat_text,base_group_slug from mod_tiers where currency_name is not null and source_pool in ('liquid','essence','alloy')"):
    k = re.sub(r"\([^)]*\)|[\d.]+", "%", r["stat_text"] or "")
    if k in crafted: I.append(f"source of `{crafted.pop(k)}`: {r['currency_name']} on {r['base_group_slug']}")
I = sorted(I, key=lambda x: 0 if x.startswith(("uniques worn", "source of")) else 1 if x.startswith("Jewel") and "*" in x else 2)  # odd mods first, plain rares last
sec(3, "REFERENCE ITEMS (*=crafted mod)", I)

equipped = [f"{s}: {items[i]['name']}" for s, i in slots.items() if i in items and items[i]["rar"] == "UNIQUE"]
if equipped: SEC[-1][2].insert(0, "uniques worn: " + ", ".join(equipped)) if SEC and SEC[-1][1].startswith("REFERENCE ITEMS") else None

# ---------- 3. skills
S = []
def lv(e, n):
    l = J(e["level_scaling_json"]); return next((x for x in l if x.get("gem_level") == n), l[-1] if l else {})
for n in skills:
    g = gem.get(n)
    if not eff.get(n) and not g: continue
    head = f"{n}: "
    if g: head += (f"L{g['required_level']}+; " if g["required_level"] > 1 else "") + ("%s; " % "/".join(k for k in ("str", "dex", "int") if J(g["req_weights_json"], {}).get(k)) if any(J(g["req_weights_json"], {}).values()) else "")
    sp = [e["spirit_res_l20"] for e in eff.get(n, []) if e["spirit_res_l20"]]
    if sp: head += f"SPIRIT {sp[0]}; "
    if n == "Blasphemy": head += "SPIRIT 60 per socketed Curse; "
    parts = []; seen_p = set()
    for e in eff.get(n, [])[:4]:
        a, b = lv(e, 1), lv(e, 20); f = []
        if b.get("attack_damage_pct"): f.append(f"attack damage {a.get('attack_damage_pct'):.0f}%->{b['attack_damage_pct']:.0f}% (L1->L20)")
        if e["cooldown"]: 
            i = lua.find(f'skills["{e["skill_id"]}"]'); u = re.search(r"storedUses = (\d+)", lua[i:i + 6000]) if i >= 0 else None
            f.append(f"cooldown {e['cooldown']}s" + (f" x{u[1]} uses" if u else ""))
        if e["mana_cost_l20"]: f.append(f"mana {e['mana_cost_l20']} at L20")
        for ss in J(e["stat_sets_json"]):
            c = "; ".join(ss.get("constant_stats") or [])
            flags = [z for z in ss.get("stats") or [] if re.search(r"never_|global_(poison|maim|bleed|always)|deal_no_damage|cannot|consume", z)]
            if ss.get("label") or c or flags: f.append(f"{ss.get('label') or 'part'}: {c}" + (f" {flags}" if flags else ""))
        t = ", ".join(f)
        if t and t not in seen_p: seen_p.add(t); parts.append(t)
    S.append(cut(head + cut(" || ".join(parts), 400) + (" | " + cut(g["description"], 200) if g else ""), 600))
sec(2, "SKILLS (game data)", S)
kw = []
for r in db.execute("select term,definition_clean from keywords"):
    if any(r["term"] == N[i]["name"] for i in notab) or r["term"] in names and r["term"] not in gem and r["term"] not in uniq and r["definition_clean"]: kw.append(f"{r['term']}: {cut(r['definition_clean'], 260)}")
F = []
for r in db.execute("select * from mechanics_facts"):
    t = f"{r['title']} {r['tags_json']}"; h = sum(1 for n in set(skills) | set(card.get("keyUniques") or []) if len(n) > 5 and mentions(n, r["title"])) * 3 + sum(1 for n in skills if len(n) > 5 and " " in n and mentions(n, r["poe2_live_rule"] or ""))
    if h > 2: F.append((h, f"{r['title']}: {cut(r['poe2_live_rule'], 900)}"))
F.sort(key=lambda t: -t[0]); sec(2, "VERIFIED MECHANIC NOTES", kw[:4] + [f[1] for f in F[:2]])
changed = " ".join(p[1] for p in P)
sup_all = list(dict.fromkeys([s[0] for g in groups for s in g[2]] + [n for n in names if n in gem and "support" in gem[n]["gem_kind"]])); X = []
for n in sup_all:
    e = [e for e in eff.get(n, [])]; c = "; ".join(x for y in e for ss in J(y["stat_sets_json"]) for x in ss.get("constant_stats") or [])
    pn = next((p[1] for p in P if re.match(re.escape(n) + r"( Support|:| now)", p[1].split("] ", 1)[-1])), "")
    if pn and pn.startswith("[1.0.1"): c = "CHANGED IN 1.0.1, use the patch line: " + pn.split("] ", 1)[-1]
    X.append(f"{n}: {cut(c or (gem[n]['description'] if n in gem else '?'), 230 if pn.startswith('[1.0.1') else 115)}" + limits([ss for y in e for ss in J(y["stat_sets_json"])], gem[n]["description"] if n in gem else ""))
sec(3, "SUPPORTS used here", X)

# ---------- 4. uniques and prices
prices = {}
for f in glob.glob(str(CACHE / "http/*poe2scout*.json")):
    try: o = json.loads(Path(f).read_text())
    except ValueError: continue
    if "Conquerors" not in str(o.get("key")): continue
    d = o.get("data"); d = d if isinstance(d, list) else (d or {}).get("Items") if isinstance(d, dict) else None
    for it in d if isinstance(d, list) else []:
        n = (it.get("Name") or it.get("Text") or "").strip() if isinstance(it, dict) else ""
        if n and isinstance(it.get("CurrentPrice"), (int, float)) and (n not in prices or prices[n][1] < (o.get("cached_at") or 0)): prices[n] = (it["CurrentPrice"], o.get("cached_at") or 0)
div = prices.get("Divine Orb", (None,))[0]
def price(n):
    if n not in prices: return "no cached price, NEEDS_TRADE2" if n in uniq else ""
    p = prices[n][0]; return f"{p:.0f} ex" + (f" ({p / div:.1f} div)" if div and p > div * 0.5 else "")
U = [f"1 div = {div:.0f} ex (poe2scout cache)"] if div else []
for n in dict.fromkeys([n for n in names if n in uniq] + [i["name"] for i in items.values() if i["rar"] == "UNIQUE" and i["name"] in uniq]):
    r = uniq[n]; b = bases.get(r["base_type"]); rq = (J(b["properties_json"], {}).get("requirements") or {}) if b else {}
    U.append(f"{n} ({r['base_type']}, {r['slot_category']}): {cut('; '.join(J(r['implicits_json']) + J(r['explicits_json'])), 260)} | {price(n)}" + (f" | needs {', '.join(f'{k} {v}' for k, v in rq.items() if v)}" if any(rq.values()) else "") + (" | OVER BUDGET, chase only" if div and prices.get(n, (0,))[0] > 20 * div else "") + (" | says No longer obtainable: check live" if "No longer" in str(r["drop_source"]) else ""))
lin = [f"{n} {price(n)}" for n in sup_all + [x for i in items.values() for x in i["runes"]] if n in prices and prices[n][0] >= 20]
if lin: U.append("other costly parts: " + ", ".join(dict.fromkeys(lin)))
sec(2, "UNIQUES AND CACHED PRICES", U)

# ---------- 5. tree
def stale(n): return " [STALE NUMBERS: see PATCH CHANGES]" if any(p[0] == "1.0.1" and about(n, p[1].split("] ", 1)[-1]) and "now" in p[1] for p in P) else ""
L = []; A_ = {r["name"]: r for r in db.execute("select * from anoints")}
for i in [i for i in notab if N[i]["is_ascendancy"]]:
    o = J(N[i]["options_json"], {}); L.append(f"ASC {N[i]['name']}{stale(N[i]['name'])}: {cut('; '.join(J(N[i]['stats_json'])), 230)}" + (f" CHOICE of {', '.join(v['name'] for v in o.values())}; reference took {html.unescape(over.get(i, '?'))}" if o else ""))
main = sorted((i for i in notab if not N[i]["is_ascendancy"]), key=lambda i: dist.get(i, 99))
for i in main: L.append(f"d={dist.get(i, '?')}{' set' + wset[i] if i in wset else ''} {N[i]['name']}{stale(N[i]['name'])}: {cut('; '.join(J(N[i]['stats_json'])), 105)}")
for i in extra: L.append(f"(card, not on reference) d={dist.get(i, '?')} {N[i]['name']}{stale(N[i]['name'])}: {cut('; '.join(J(N[i]['stats_json'])), 105)}")
an = [re.sub(r".*Allocates ", "", m) for it in items.values() for _, m in it["mods"] if "Allocates " in m]
for n in dict.fromkeys(an + [n for n in names if n in A_]):
    if n in A_: L.append(f"ANOINT {n}: {A_[n]['emotion_1']} -> {A_[n]['emotion_2']} -> {A_[n]['emotion_3']} ({cut('; '.join(J(A_[n]['stats_json'])), 100)})")
sec(3, f"TREE (d = steps from {cls} start {start.get(cls)}; setN = weapon-set point; reference has {len(taken)} nodes)", L)

# ---------- 6. measured hits
H = []; FACT = {"hits": [], "frozen": False}
if xml and not A.no_pob:
    try:
        sys.path.insert(0, str(Path(__file__).parent))
        import fast_pob
        jobs, what = [], []
        fz = [e for n in skills for e in eff.get(n, []) if "SkillConsumesFreeze" in (e["skill_types_json"] or "")]
        x0 = re.sub(r'<Input boolean="true" name="conditionEnemyFrozen"/>', "", xml)
        FACT["frozen"] = bool(fz)
        if fz: x0 = x0.replace('<ConfigSet id="1">', '<ConfigSet id="1"><Input boolean="true" name="conditionEnemyFrozen"/>', 1)
        for i, act, sup, st, src, a_ in [(g[0], g[1], g[2], g[3], g[4], a) for g in groups for a in g[1][:2]]:
            for e in [e for e in eff.get(a_[0], []) if (lv(e, 20).get("attack_damage_pct") or lv(e, 20).get("damage_effectiveness") or any(re.search(r"base_\w*damage", k) for k in lv(e, 20).get("stats") or {}) or "CreatesMinion" in (e["skill_types_json"] or ""))][:1]:
                sets = [s for s in J(e["stat_sets_json"])]
                for k, ss in enumerate(sets[:3], 1):
                    what.append((i, a_, e, k, ss, st))
        passes = sorted({w[3] for w in what})  # one load per part number
        jobs = [(x0, [["x", w[0], [[w[2]["skill_id"], k]] if k > 1 else []] for w in what if w[3] == k]) for k in passes]
        got = {(k, n): r for k, res in zip(passes, fast_pob.eval_parallel(jobs, lean=True)) for n, r in enumerate(res[2])}; seen_k = collections.Counter()
        for i, a_, e, k, ss, st in what:
            row = got[(k, seen_k[k])]; seen_k[k] += 1; v = 0 if "WRONG" in row.get("flag", "") else row.get("AverageDamage", 0); dot = 0 if "WRONG" in row.get("flag", "") else row.get("TotalDotDPS", 0); mi = 0 if "WRONG" in row.get("flag", "") else row.get("MinionDPS", 0)
            if mi: FACT["hits"].append([mi, i, a_[0], [[e["skill_id"], k]] if k > 1 else [], st]); H.append(f"{a_[0]}: {mi:,.0f} damage over time or hits per second of ONE minion (group {i}, part {k})"); continue
            if v or dot > 1000: FACT["hits"].append([max(v, dot), i, f"{a_[0]}{' ' + ss['label'] if ss.get('label') else ''}", [[e["skill_id"], k]] if k > 1 else [], st])
            if v or dot > 1000: H.append(f"{a_[0]}{' / ' + ss['label'] if ss.get('label') else ''}: {v:,.0f} average hit" + (f" + {dot:,.0f} damage over time per second (Ignite {row.get('IgniteDPS', 0):,.0f})" if dot > 1000 else "") + f" (group {i}, part {k})")
        H = sorted(H, key=lambda s: -max(float(x.replace(",", "")) for x in re.findall(r"([\d,]+) (?:average|damage over)", s)))
        if H: H.insert(0, "Average damage of ONE hit, and damage over time per second, on the reference gear" + (", target Frozen" if fz else "") + ". Compare sizes only; PoB2 knows no trigger or cooldown rate.")
    except Exception as ex: ERR.add("PoB2 hits failed: " + cut(ex, 160))
sec(1, "MEASURED IN PoB2", H)

if ERR: SEC.insert(0, [0, "NOT AVAILABLE", sorted(ERR)])

head = [f"# Dossier: {A.id}", f"card: {card['title']} | {cls} / {', '.join(asc)} | {card.get('category')} | names in card: {len(names)}", f"card file: {Path(card_file).relative_to(ROOT)}" + (f" | decoded reference build: .dossier/{A.id}/ref.xml" if ref is not None else " | NO REFERENCE PLAYER in the sample")]
unk = [n for n in names if n not in gem and n not in uniq and n not in byname and n not in asc and n not in (card.get("classes") or []) and n not in ov and not eff.get(n) and n not in bases]
if unk: head.append("names not found as gem, unique, notable or base: " + ", ".join(unk[:12]))
if xml and ref is not None:
    FACT.update(names=names, character=ref["character"], level=ref["level"], dead=[[n, k[0]] for n, k in dead.items() if any(f"DEAD LINK on the reference player: `{n}`" in x for x in T)], groups=[[g[0], g[1][0][0], [s[0] for s in g[2]]] for g in groups],
                over=[i["name"] for i in items.values() if i["rar"] == "UNIQUE" and div and prices.get(i["name"], (0,))[0] > 20 * div], prices={n: p[0] for n, p in prices.items()}, div=div)
    RH = [f"- Skill groups: " + "; ".join(f"{n} = {m}" for n, m, _ in FACT["groups"]) + "."]
    if FACT["hits"]: RH.append("- probes: " + json.dumps([[h[2][:24], h[1], h[3]] if h[3] else [h[2][:24], h[1]] for h in sorted(FACT["hits"], reverse=True)[:6]], ensure_ascii=False))
    _it = {i: [html.unescape(x.strip()) for x in re.sub(r"<[^>]*>", "", b).splitlines() if x.strip()][1:3] for i, b in re.findall(r'(?s)<Item id="(\d+)"[^>]*>(.*?)</Item>', xml)}
    RH.append("- Jewel sockets (node id = jewel): " + "; ".join(f"{n} = {' '.join(_it.get(i, ['?']))}" for i, n in re.findall(r'<Socket itemId="([1-9]\d*)" nodeId="(\d+)"', xml)))
    _n = {str(r[0]): r for r in db.execute("select node_id,name,is_notable,is_keystone,is_ascendancy,is_jewel_socket,is_class_start,connections_json,stats_json from passive_nodes")}
    _tk = set(re.search(r'<Spec [^>]*?nodes="([^"]*)"', xml)[1].split(",")); _ws = {n for v in re.findall(r'<WeaponSet\d nodes="([^"]*)"', xml) for n in v.split(",")}; _ad = {}
    for i, r in _n.items():
        for j in json.loads(r[7] or "[]"): _ad.setdefault(i, set()).add(str(j)); _ad.setdefault(str(j), set()).add(i)
    _lf = [i for i in sorted(_tk) if i in _n and i not in _ws and not any(_n[i][2:7]) and len(_ad.get(i, set()) & _tk) == 1]
    RH.append("- Small nodes at a branch end, free to drop: " + ("; ".join(f"{i} = {_n[i][1]} ({'; '.join(json.loads(_n[i][8] or '[]'))[:60]})" for i in _lf[:8]) or "none, drop a whole branch or keep the level of the reference"))
    sec(0, "RECIPE DATA for fast_pob (never cut)", [x[2:] if x.startswith("- ") else x for x in RH])
    (ROOT / ".dossier" / A.id / "facts.json").write_text(json.dumps(FACT, ensure_ascii=False))
def render(): return "\n".join(head + [l for p, t, ls in SEC for l in ["", f"## {t}"] + ["- " + x for x in ls]])
dropped = collections.Counter()
# soft caps in characters: first shorten sections that are over their cap, from the end; traps are never cut
CAP = {"TRAPS": 10**6, "PATCH": 1900, "REFERENCE P": 3300, "MEASURED": 900, "SKILLS": 4000, "VERIFIED": 2000, "UNIQUES": 2200, "REFERENCE I": 2900, "SUPPORTS": 2500, "TREE": 3000}
def excess(s):
    c = next((v for k, v in CAP.items() if s[1].startswith(k)), 1000); return sum(len(x) + 3 for x in s[2]) / (c * A.limit / 22000)
while len(render()) > A.limit:
    pool = [s for s in SEC if len(s[2]) > 1 and s[0] > 0]
    if not pool: break
    s = max(pool, key=excess); s[2].pop(); dropped[s[1].split(" (")[0]] += 1
print(render())
if dropped: print("\nCUT to fit the limit: " + ", ".join(f"{k} -{v} lines" for k, v in dropped.items()) + ". Rerun with a larger --limit only if you need them.")
