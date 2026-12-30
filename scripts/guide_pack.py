#!/usr/bin/env python3
"""One file with everything an agent needs to write a `full` guide: facts, prices, affordable mods, supports, a PoB2 starter.

  ../../poe2brain/.venv/bin/python scripts/guide_pack.py <card-id> [--out pack.txt] [--limit 32000]
Runs full_dossier.py, then starter_recipe.py and fast_pob.py, then adds option lists. Read only, offline."""
import argparse, collections, glob, html, json, os, re, sqlite3, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import fast_pob as fp

ap = argparse.ArgumentParser(); ap.add_argument("id"); ap.add_argument("--out"); ap.add_argument("--limit", type=int, default=32000)
A = ap.parse_args(); H = Path(__file__).parent; D = fp.ROOT / ".dossier" / A.id; O = []
def run(*a): r = subprocess.run([sys.executable, str(H / a[0]), *a[1:]], capture_output=True, text=True, env={**os.environ, "PYTHONHASHSEED": "0"}); return (r.stdout + ("\n" + r.stderr[-600:] if r.returncode and not r.stdout else "")).strip()
def J(s, d=None):
    try: return json.loads(s) if s else (d if d is not None else [])
    except ValueError: return d if d is not None else []
def cut(s, n): s = re.sub(r"\s+", " ", str(s)).strip(); return s if len(s) <= n else s[:n - 1] + "…"

def limits(stat_sets, desc=""):
    """Drawbacks that the plain stat text of a gem hides: behaviour flags and restricting words of the description."""
    f = [z.replace("_", " ") for ss in stat_sets for z in ss.get("stats") or [] if isinstance(z, str) and re.search(r"cannot|never_|_only_|no_longer|disable|prevent", z) and not re.search(r"cannot_be_reflected|not_removed", z)]
    d = [s for s in re.split(r"(?<=\.)\s", desc or "") if re.search(r"prevent|cannot|can't|instead|no longer|but ", s)]
    return " LIMIT: " + cut("; ".join(d or f), 190) if d or f else ""


O.append(run("full_dossier.py", A.id, "--limit", str(A.limit)))
if not (D / "facts.json").is_file(): print("\n".join(O)); sys.exit("no reference player: starter and option lists skipped")
auto = run("starter_recipe.py", A.id)
xml = (D / "ref.xml").read_text(); F = json.loads((D / "facts.json").read_text()); price = F["prices"]
db = sqlite3.connect(f"file:{fp.DEFAULT_DB}?mode=ro", uri=True); db.row_factory = sqlite3.Row
def ex(n): return f"{price[n]:.0f} ex" if n in price else "no price"

# supports that fit the main damage skills
gl = fp.GameLookup(fp.DEFAULT_DB, fp.DEFAULT_POB_DATA); top = list(dict.fromkeys(next((a for _, a, _ in F["groups"] if h[2].startswith(a)), "") for h in sorted(F["hits"], reverse=True)[:6]))[:3]
top = [t for t in top if t]; ok = {t: gl.compatible_supports(t) or set() for t in top}
if top:
    O.append(f"\n## SUPPORTS THAT FIT {' / '.join(top)} (numbers after the name: which of these skills it fits)")
    text = {}; lim_ = collections.defaultdict(list)
    for r in db.execute("select g.gem_name n, m.stat_sets_json s from gem_granted_effects g join skill_mechanics m using(skill_id) where g.is_live_poe2=1"):
        lim_[r["n"]] += J(r["s"]); text.setdefault(r["n"], "; ".join(x for ss in J(r["s"]) for x in ss.get("constant_stats") or []))
    info = {r["name"]: r for r in db.execute("select name,description,required_level from gems where gem_kind like '%support%' and is_live_poe2=1")}
    used = {s for g in F["groups"] for s in g[2]}; L = []
    O += [f"- used by the reference (texts above): " + "; ".join(f"{n} [{''.join(str(i + 1) for i, k in enumerate(top) if n in ok[k])}]" for n in sorted(used) if any(n in ok[k] for k in top))]
    nf = Path(os.environ.get("POE2BRAIN_CACHE", str(Path.home() / ".cache/poe2brain"))) / "patch_feed/notes.sqlite"; new = {}
    if nf.is_file():
        for x in sqlite3.connect(f"file:{nf}?mode=ro", uri=True).execute("select body from changes where patch like '1.0.%' order by patch"):
            b = x[0].split(" > ")[-1]; m = re.match(r"(?:The )?(.+?)(?: Support)?(?::| now| no longer)", b)
            if m and "New " not in b[:5]: new[m[1]] = b
    skip = [w for w in ("poison", "bleed", "ignite", "minion", "totem", "curse", "warcry", "shapeshift", "channel", "corpse") if w not in (json.dumps([g[2] for g in F["groups"]]) + " ".join(top)).lower()]
    for n in sorted(set().union(*ok.values()) - used):
        t = text.get(n) or (info[n]["description"] if n in info else "")
        if n in new: t = "CHANGED IN 1.0.x: " + new[n]
        if any(w in (n + str(t)).lower() for w in skip): continue
        if re.search(r"Endurance|Parried|Knockback|Leech|Accuracy|Break \d+% more Armour|Life Flask|Pin buildup|Can once again", str(t)): continue
        rank = 0 if re.search(r"more [\w ]*Damage|Extra|Penetrat|[Cc]ritical|damage taken", str(t)) else 1 if re.search(r"[Cc]ooldown|Area|Freez|Chill|Shock|Exposure|Rearm|additional|Cost", str(t)) else 2
        if rank < 2: L.append((rank, f"- {n} [{''.join(str(i + 1) for i, k in enumerate(top) if n in ok[k])}]: {cut(t, 170 if n in new else 120)}{limits(lim_[n], info[n]['description'] if n in info else '')}" + (f" ({ex(n)})" if price.get(n, 0) >= 20 else "")))
    left = len(L) - 85
    if left > 0: L = sorted(L)[:85]; O.append(f"- ({left} weaker matches not listed)")
    O += [x for _, x in sorted(L)]

# affordable mods for the bases in the starter
groups = {r[0] for r in db.execute("select distinct base_group_slug from mod_tiers")}
def group(base):
    r = db.execute("select item_class,tags_json from base_items where name=?", (base,)).fetchone()
    if not r: return None
    c = r["item_class"].replace(" ", "_"); a = next((t[:-7] for t in J(r["tags_json"]) if t.endswith("_armour") and t != "body_armour"), ""); c = {"Shield": "Shields", "Staff": "Staves", "Quarterstaff": "Quarterstaves", "Focus": "Foci"}.get(c, c)
    return next((g for g in (f"{c}s_{a}", f"{c}_{a}", base, c + "s", c) if g in groups), None)
rec = json.loads((D / "recipe.json").read_text()) if (D / "recipe.json").is_file() else {"items": {}, "jewels": {}}
seen = {}
for s, o in list(rec["items"].items()) + list(rec["jewels"].items()):
    if isinstance(o, dict) and o.get("base"): seen.setdefault(group(o["base"]), []).append((s, o["base"]))
if seen: O.append("\n## AFFORDABLE MODS (middle tier, one line per item class; write them into the recipe as they stand here, middle of the range)")
for g, who in seen.items():
    if not g: O.append(f"- {who}: mod group not found"); continue
    fam = collections.defaultdict(dict)
    for r in db.execute("select affix_side a,family_id f,internal_rank_asc i,required_level l,stat_text t from mod_tiers where base_group_slug=? and source_pool='normal' and stat_text is not null order by internal_rank_asc", (g,)): fam[(r["a"], r["f"], re.sub(r"[\d.()-]+", "", r["t"]))][r["i"]] = r
    out = {"prefix": [], "suffix": []}
    for (a, f, _), t in fam.items():
        k = sorted(t); r = t[k[max(0, len(k) - 3)]]
        if a in out and not re.search(r"Light Radius|Rarity|per Enemy Killed|Thorns|Flask|Rage|Minion|Allies|Presence|Totem|Shapeshift|Herald|Warcr|Companion|Banner", r["t"]): out[a].append(cut(fp.mid_roll_mod(r["t"]).replace("\n", " / "), 75))
    b = {n for _, n in who}; rq = []
    for n in b:
        p = J((db.execute("select properties_json p from base_items where name=?", (n,)).fetchone() or {"p": ""})["p"], {}); rq.append(f"{n} needs {', '.join(f'{k} {v}' for k, v in (p.get('requirements') or {}).items() if v) or 'nothing'}")
    lim = 24 if g in ("Ruby", "Sapphire", "Emerald", "Diamond") else 22
    O.append(f"- {g} ({'; '.join(rq)})\n  P: {'; '.join(out['prefix'][:lim])}\n  S: {'; '.join(out['suffix'][:lim])}")

O.append("\n## RUNES (armour effect | weapon effect | price)")
want = {x[6:] for x in map(str.strip, xml.splitlines()) if x.startswith("Rune: ") and x != "Rune: None"} | {f"Greater {n} Rune" for n in ("Iron", "Desert", "Glacial", "Storm", "Body", "Mind", "Robust", "Adept", "Resolve", "Rebirth", "Vision")}
for n in sorted(want):
    r = db.execute("select slot_effects_json from augments where name=?", (n,)).fetchone()
    if r: e = J(r[0], {}); O.append(f"- {n}: {cut('; '.join(e.get('Armour') or e.get('All Equipment') or ['-']), 70)} | {cut('; '.join(e.get('Martial Weapon') or e.get('Wand or Staff') or ['-']), 70)} | {ex(n)}")

# free branches of the tree
N = {str(r["node_id"]): r for r in db.execute("select node_id,name,is_notable,is_keystone,is_ascendancy,is_jewel_socket,is_class_start,connections_json,stats_json from passive_nodes")}
taken = set(re.search(r'<Spec [^>]*?nodes="([^"]*)"', xml)[1].split(",")) & set(N); ws = {n for v in re.findall(r'<WeaponSet\d nodes="([^"]*)"', xml) for n in v.split(",")}; adj = collections.defaultdict(set)
for i in N:
    for j in J(N[i]["connections_json"]):
        if i in taken and str(j) in taken: adj[i].add(str(j)); adj[str(j)].add(i)
B = []
for i in sorted(taken):
    if N[i]["is_ascendancy"] or N[i]["is_class_start"] or len(adj[i]) != 1: continue
    ch = [i]; p = next(iter(adj[i]))
    while len(adj[p]) == 2 and not N[p]["is_class_start"] and len(ch) < 9: q = next(x for x in adj[p] if x != ch[-1]); ch.append(p); p = q
    names = [N[x]["name"] for x in ch if N[x]["is_notable"] or N[x]["is_keystone"] or N[x]["is_jewel_socket"]]
    B.append((len(ch), f"- {len(ch)} points{' (weapon set points)' if ch[0] in ws else ''}: {cut(', '.join(names) or '; '.join(J(N[i]['stats_json'])), 110)} | dropNodes {json.dumps(ch)}"))
O.append("\n## TREE BRANCHES YOU CAN DROP to reach a lower level (1 level = 1 point)"); O += [b for _, b in sorted(B)][:14]

O.append("\n" + auto)
if (D / "recipe.json").is_file(): O.append("Result of this recipe in PoB2:\n" + run("fast_pob.py", str(D / "recipe.json"), "--out", str(D / "auto_pob.txt")) + "\n\n## recipe.json of the automatic starter\n" + re.sub(r"\n\s{3,}", " ", json.dumps(rec, ensure_ascii=False, indent=1)))
t = "\n".join(O); Path(A.out).write_text(t) if A.out else print(t)
if A.out: print(f"pack: {len(t)} characters, {A.out}")
