#!/usr/bin/env python3
"""Read-only, zero-network price audit report for PoE2 Build Atlas.

Checks three high-signal conditions without mutating any card or storing history:
  (a) Lower-bound sum of keyUniques exceeds current profile.budget ceiling (1/5/10/20 div, +10% tolerance).
  (b) One or more keyUniques have missing price feeds.
  (c) Cross-source divergence >= 2x between poe2scout (prices.json) and already-cached poe.ninja economy data (>= 0.2 div).
"""
from __future__ import annotations

import argparse
import glob
import json
import os
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PACKS = ROOT / "public" / "data" / "packs.json"
DEFAULT_PRICES = ROOT / "public" / "data" / "prices.json"
DEFAULT_CACHE = Path(os.environ.get("POE2BRAIN_CACHE", str(Path.home() / ".cache" / "poe2brain")))
DEFAULT_LEAGUE = "Conquerors of Wraeclast"

BUDGET_CEILING_DIV = {
    5: 1.0,
    4: 5.0,
    3: 10.0,
    2: 20.0,
}


def load_cached_ninja_prices(cache_dir: Path, league: str) -> dict[str, dict]:
    """Read already-cached poe.ninja economy JSON files for the target league (zero network)."""
    http_dir = cache_dir / "http"
    if not http_dir.is_dir():
        return {}
    league_token = league.split()[0].lower()
    files: list[tuple[float, dict]] = []
    for p in glob.glob(str(http_dir / "*.json")):
        try:
            obj = json.loads(Path(p).read_text(encoding="utf-8"))
        except Exception:
            continue
        url = str(obj.get("key") or "")
        low_url = url.lower()
        if "poe.ninja/poe2/api/economy/" not in low_url or league_token not in low_url:
            continue
        files.append((float(obj.get("cached_at") or 0), obj))

    files.sort(key=lambda x: x[0], reverse=True)
    out: dict[str, dict] = {}
    for ts, obj in files:
        url = str(obj.get("key") or "")
        data = obj.get("data")
        if not isinstance(data, dict):
            continue
        dt = datetime.fromtimestamp(ts).strftime("%Y-%m-%d") if ts else "unknown"
        core = data.get("core") or {}
        if core.get("primary") != "divine":
            continue
        rates = core.get("rates") or {}
        ex_rate = rates.get("exalted")
        lines = data.get("lines") or []
        if not isinstance(lines, list):
            continue

        if "/exchange/current/overview" in url:
            id_to_name = {
                str(it.get("id")): str(it.get("name") or "").strip()
                for it in (data.get("items") or [])
                if isinstance(it, dict) and it.get("id") and it.get("name")
            }
            for ln in lines:
                if not isinstance(ln, dict):
                    continue
                nm = id_to_name.get(str(ln.get("id") or ""), "").lower()
                pv = ln.get("primaryValue")
                if not nm or nm in out or not isinstance(pv, (int, float)) or pv <= 0:
                    continue
                out[nm] = {
                    "div": float(pv),
                    "ex": float(pv) * float(ex_rate) if isinstance(ex_rate, (int, float)) else None,
                    "listingCount": None,
                    "date": dt,
                    "endpoint": "exchange",
                }
        elif "/stash/current/item/overview" in url:
            # Prefer non-corrupted entries; among them pick highest listingCount
            best_by_name: dict[str, dict] = {}
            for ln in lines:
                if not isinstance(ln, dict):
                    continue
                nm = str(ln.get("name") or "").strip().lower()
                pv = ln.get("primaryValue")
                if not nm or nm in out or not isinstance(pv, (int, float)) or pv <= 0:
                    continue
                corrupted = bool(ln.get("corrupted"))
                listings = int(ln.get("listingCount") or 0)
                cand = {
                    "div": float(pv),
                    "ex": float(pv) * float(ex_rate) if isinstance(ex_rate, (int, float)) else None,
                    "listingCount": listings,
                    "corrupted": corrupted,
                    "date": dt,
                    "endpoint": "stash",
                }
                prev = best_by_name.get(nm)
                if prev is None:
                    best_by_name[nm] = cand
                elif prev["corrupted"] and not corrupted:
                    best_by_name[nm] = cand
                elif prev["corrupted"] == corrupted and listings > (prev["listingCount"] or 0):
                    best_by_name[nm] = cand
            for nm, val in best_by_name.items():
                val.pop("corrupted", None)
                out[nm] = val
    return out


def build_report(packs: list[dict], prices: dict, ninja: dict[str, dict], tolerance: float = 0.10) -> dict:
    price_items: dict[str, dict] = prices.get("items") or {}
    ex_per_div = float(prices.get("exPerDiv") or 1.0)
    over_budget: list[dict] = []
    missing_items: list[dict] = []
    divergences: list[dict] = []

    builds = [b for p in packs for b in (p.get("builds") or []) if b.get("kind") == "build"]
    for b in builds:
        if b.get("status") == "deprecated":
            continue
        key_uniques = list(b.get("keyUniques") or [])
        if not key_uniques:
            continue

        total_div = 0.0
        missing_for_card: list[str] = []
        floor_items: list[str] = []
        breakdown: list[dict] = []
        for nm in key_uniques:
            info = price_items.get(nm)
            if not info or info.get("priceKind") == "missing" or info.get("div") is None:
                missing_for_card.append(nm)
                continue
            d_val = float(info["div"])
            total_div += d_val
            if info.get("priceKind") == "floor_random":
                floor_items.append(nm)
            breakdown.append(
                {
                    "name": nm,
                    "div": round(d_val, 2),
                    "priceKind": info.get("priceKind"),
                    "priceSource": info.get("priceSource"),
                    "date": info.get("date"),
                }
            )

        if missing_for_card:
            missing_items.append(
                {
                    "id": b["id"],
                    "title": b.get("title"),
                    "budget": (b.get("profile") or {}).get("budget"),
                    "missing": missing_for_card,
                }
            )

        budget = (b.get("profile") or {}).get("budget")
        ceiling = BUDGET_CEILING_DIV.get(budget)
        if ceiling is not None and total_div > ceiling * (1.0 + tolerance):
            over_budget.append(
                {
                    "id": b["id"],
                    "title": b.get("title"),
                    "budget": budget,
                    "ceilingDiv": ceiling,
                    "keyUniquesSumDiv": round(total_div, 2),
                    "hasFloorRandom": bool(floor_items),
                    "floorRandomItems": floor_items,
                    "note": "Lower bound only (starter rares not included). Verify core vs upgrade & source before editing budget.",
                    "items": breakdown,
                }
            )

    for nm, info in sorted(price_items.items()):
        if info.get("priceKind") == "missing" or info.get("div") is None:
            continue
        low = nm.lower()
        n_info = ninja.get(low)
        if not n_info and low == "morrigan's insight":
            n_info = ninja.get("mórrigan's insight")
        if not n_info:
            continue
        s_div = float(info["div"])
        n_div = float(n_info["div"])
        if max(s_div, n_div) < 0.2 or min(s_div, n_div) <= 0:
            continue
        ratio = max(s_div, n_div) / min(s_div, n_div)
        if ratio >= 2.0:
            divergences.append(
                {
                    "name": nm,
                    "scoutDiv": round(s_div, 2),
                    "scoutEx": info.get("ex"),
                    "scoutDate": info.get("date"),
                    "scoutSource": info.get("priceSource"),
                    "ninjaDiv": round(n_div, 2),
                    "ninjaListings": n_info.get("listingCount"),
                    "ninjaDate": n_info.get("date"),
                    "ratio": round(ratio, 2),
                    "priceKind": info.get("priceKind"),
                }
            )

    over_budget.sort(key=lambda x: x["keyUniquesSumDiv"] - x["ceilingDiv"], reverse=True)
    divergences.sort(key=lambda x: x["ratio"], reverse=True)

    return {
        "snapshotDate": prices.get("snapshotDate"),
        "bookDate": prices.get("bookDate"),
        "exPerDiv": round(ex_per_div, 2),
        "buildCountChecked": len([b for b in builds if b.get("status") != "deprecated"]),
        "ninjaOverlapCount": sum(
            1
            for nm, info in price_items.items()
            if info.get("div") is not None and (nm.lower() in ninja or (nm.lower() == "morrigan's insight" and "mórrigan's insight" in ninja))
        ),
        "overBudget": over_budget,
        "missingKeyUniques": missing_items,
        "sourceDivergences": divergences,
    }


def print_text_report(rep: dict) -> None:
    print(
        f"PRICE REPORT | snapshot={rep['snapshotDate']} | bookDate={rep['bookDate']} "
        f"| 1 div={rep['exPerDiv']} ex | builds={rep['buildCountChecked']} "
        f"| ninjaOverlap={rep['ninjaOverlapCount']}"
    )
    print(f"\n[a] keyUniques sum above budget ceiling (+10% tol, lower bound only): {len(rep['overBudget'])}")
    for row in rep["overBudget"]:
        floor_tag = f" [floor_random: {', '.join(row['floorRandomItems'])}]" if row["hasFloorRandom"] else ""
        parts = ", ".join(f"{it['name']}={it['div']}d" for it in row["items"])
        print(f"  - {row['id']}: budget={row['budget']} (cap {row['ceilingDiv']}d), sum={row['keyUniquesSumDiv']}d{floor_tag} | {parts}")

    print(f"\n[b] Cards with missing keyUnique price: {len(rep['missingKeyUniques'])}")
    for row in rep["missingKeyUniques"]:
        print(f"  - {row['id']} (budget={row['budget']}): {', '.join(row['missing'])}")

    print(f"\n[c] poe2scout vs cached poe.ninja >= 2x divergence (max >= 0.2d): {len(rep['sourceDivergences'])}")
    for row in rep["sourceDivergences"]:
        fl = " [floor_random]" if row["priceKind"] == "floor_random" else ""
        lst = f", n={row['ninjaListings']}" if row["ninjaListings"] is not None else ""
        print(
            f"  - {row['name']}{fl}: scout={row['scoutDiv']}d ({row['scoutDate']}/{row['scoutSource']}) "
            f"vs ninja={row['ninjaDiv']}d ({row['ninjaDate']}{lst}) | {row['ratio']}x"
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Read-only price drift & budget-ceiling report (zero network).")
    parser.add_argument("--packs", type=Path, default=DEFAULT_PACKS)
    parser.add_argument("--prices", type=Path, default=DEFAULT_PRICES)
    parser.add_argument("--cache", type=Path, default=DEFAULT_CACHE)
    parser.add_argument("--league", default=DEFAULT_LEAGUE)
    parser.add_argument("--tolerance", type=float, default=0.10)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    packs = json.loads(args.packs.read_text(encoding="utf-8"))
    prices = json.loads(args.prices.read_text(encoding="utf-8"))
    ninja = load_cached_ninja_prices(args.cache, args.league)
    rep = build_report(packs, prices, ninja, tolerance=args.tolerance)
    if args.json:
        print(json.dumps(rep, ensure_ascii=False, indent=2))
    else:
        print_text_report(rep)


if __name__ == "__main__":
    main()
