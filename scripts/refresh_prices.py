#!/usr/bin/env python3
"""Lightweight daily poe2scout Items snapshot refresher (1 HTTP request max, no Trade2, no poe.ninja).

Run with poe2brain's Python interpreter so it reuses poe2brain.http.get_cached_json and the shared cache:
  ../../poe2brain/.venv/bin/python scripts/refresh_prices.py
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

DEFAULT_LEAGUE = "Conquerors of Wraeclast"
DEFAULT_CACHE = Path(os.environ.get("POE2BRAIN_CACHE", str(Path.home() / ".cache" / "poe2brain")))


def items_url(league: str) -> str:
    return f"https://api.poe2scout.com/poe2/Leagues/{quote(league)}/Items"


def find_cached_items(cache_dir: Path, url: str) -> tuple[Path | None, dict | None]:
    http_dir = cache_dir / "http"
    if not http_dir.is_dir():
        return None, None
    for p in glob.glob(str(http_dir / "*poe2scout*.json")):
        try:
            obj = json.loads(Path(p).read_text(encoding="utf-8"))
        except Exception:
            continue
        if str(obj.get("key") or "") == url:
            return Path(p), obj
    return None, None


def summarize_payload(data: object) -> tuple[int, float | None]:
    items = data if isinstance(data, list) else (data.get("Items") if isinstance(data, dict) else [])
    if not isinstance(items, list):
        return 0, None
    div_ex: float | None = None
    for it in items:
        if not isinstance(it, dict):
            continue
        if it.get("CategoryApiId") == "currency" and str(it.get("Text") or "").strip().lower() == "divine orb":
            pr = it.get("CurrentPrice")
            if isinstance(pr, (int, float)) and pr > 0:
                div_ex = float(pr)
                break
    return len(items), div_ex


def main() -> None:
    parser = argparse.ArgumentParser(description="Refresh the single poe2scout Items cache entry once per day.")
    parser.add_argument("--league", default=DEFAULT_LEAGUE)
    parser.add_argument("--cache", type=Path, default=DEFAULT_CACHE)
    parser.add_argument("--ttl-hours", type=float, default=20.0)
    parser.add_argument("--force", action="store_true", help="Ignore TTL and refresh now (fails on network error; stale fallback does not apply).")
    parser.add_argument("--dry-run", action="store_true", help="Inspect cache age only; make zero HTTP requests.")
    parser.add_argument("--json", action="store_true", help="Emit JSON output.")
    args = parser.parse_args()

    url = items_url(args.league)
    cache_path, cached_obj = find_cached_items(args.cache, url)
    now = time.time()
    cached_at = float(cached_obj.get("cached_at") or 0) if cached_obj else 0.0
    age_hours = (now - cached_at) / 3600.0 if cached_at else None
    ttl_seconds = max(0.0, args.ttl_hours * 3600.0)
    stale = args.force or cached_at == 0.0 or (now - cached_at) >= ttl_seconds

    status = "cached"
    payload = cached_obj.get("data") if cached_obj else None

    if args.dry_run:
        status = "would_refresh" if stale else "fresh_cache"
    else:
        try:
            from poe2brain.http import get_cached_json
        except ImportError:
            sys.exit(
                "poe2brain is not importable in this Python environment. "
                "Run with: ../../poe2brain/.venv/bin/python scripts/refresh_prices.py"
            )
        prev_ts = cached_at
        payload = get_cached_json(
            url,
            ttl_seconds=ttl_seconds,
            cache_dir=args.cache / "http",
            force_refresh=args.force,
            allow_stale_on_error=True,
        )
        cache_path, cached_obj = find_cached_items(args.cache, url)
        cached_at = float(cached_obj.get("cached_at") or 0) if cached_obj else 0.0
        age_hours = (time.time() - cached_at) / 3600.0 if cached_at else None
        status = "refreshed" if cached_at > prev_ts else "fresh_cache"

    count, div_ex = summarize_payload(payload)
    out = {
        "status": status,
        "league": args.league,
        "url": url,
        "cacheFile": str(cache_path) if cache_path else None,
        "cachedAt": datetime.fromtimestamp(cached_at).isoformat(timespec="seconds") if cached_at else None,
        "ageHours": round(age_hours, 2) if age_hours is not None else None,
        "ttlHours": args.ttl_hours,
        "itemCount": count,
        "divineEx": round(div_ex, 2) if div_ex is not None else None,
    }
    if args.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print(
            f"PRICES {status}: league={out['league']}, items={count}, "
            f"div={out['divineEx']} ex, cachedAt={out['cachedAt']}, age={out['ageHours']}h"
        )


if __name__ == "__main__":
    main()
