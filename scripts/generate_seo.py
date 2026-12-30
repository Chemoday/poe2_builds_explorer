#!/usr/bin/env python3
"""Generate static per-build SEO pages, sitemap.xml, and robots.txt into dist/.

Runs after `vite build` using only the Python 3 standard library.
- Rewrites dist/index.html with a static crawlable build index inside <div id="app">.
- Creates dist/builds/<id>/index.html for every build card (HTTP 200 on GitHub Pages)
  with unique <title>, meta description, canonical URL, Open Graph / Twitter tags,
  JSON-LD Article + BreadcrumbList, semantic static HTML inside <div id="app">,
  and rewritten ../../ relative asset/data paths so both local serve.py and
  GitHub Pages subpaths work seamlessly.
- Writes dist/sitemap.xml (excluding deprecated builds) and dist/robots.txt.
"""
from __future__ import annotations

import html
import json
import os
import pathlib
import re
import sys
import xml.sax.saxutils as sax

DEFAULT_SITE_URL = "https://chemoday.github.io/poe2_builds_explorer/"
SAFE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
TOKEN_RE = re.compile(r"\[\[([^\]]+)\]\]")
TAG_RE = re.compile(r"<[^>]+>")


def strip_markup(text: str) -> str:
    clean = TOKEN_RE.sub(r"\1", text or "")
    clean = TAG_RE.sub("", clean)
    return re.sub(r"\s+", " ", clean).strip()


def truncate_desc(text: str, max_len: int = 160) -> str:
    clean = strip_markup(text)
    if len(clean) <= max_len:
        return clean
    return clean[: max_len - 1].rstrip() + "…"


def esc(val: str) -> str:
    return html.escape(str(val or ""), quote=True)


def safe_json_ld(obj: object) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def replace_tag_attr(doc: str, pattern: str, replacement: str) -> str:
    out, count = re.subn(pattern, replacement, doc, count=1, flags=re.I | re.S)
    return out if count else doc


def normalize_site_url(raw: str) -> str:
    url = raw.strip()
    if not url.endswith("/"):
        url += "/"
    return url


def render_static_build_html(build: dict, site_url: str) -> str:
    bid = build["id"]
    title = esc(build.get("title") or bid)
    cls_parts = list(build.get("classes") or []) + list(build.get("ascendancies") or [])
    cls_label = esc(" / ".join(cls_parts))
    category = esc(build.get("category") or "")
    status = esc(build.get("status") or "")
    short = esc(strip_markup(build.get("short") or ""))
    status_note = esc(strip_markup(build.get("statusNote") or ""))
    profile = build.get("profile") or {}
    updated = esc((build.get("provenance") or {}).get("updatedAt") or "")

    parts = [
        '<main style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;line-height:1.5">',
        '<nav aria-label="Breadcrumb"><a href="../../" style="color:#d8b36a">PoE2 Build Atlas</a>',
        f' / <span>{cls_label}</span>' if cls_label else "",
        "</nav>",
        "<article>",
        f"<h1>{title}</h1>",
        f'<p><strong>{cls_label}</strong> · Category: {category} · Status: {status}'
        + (f" · Updated: {updated}" if updated else "")
        + "</p>",
        f"<p>{short}</p>" if short else "",
        f"<p>{status_note}</p>" if status_note else "",
    ]

    axes = [
        ("Damage", profile.get("dmg")),
        ("Survivability", profile.get("surv")),
        ("Clear", profile.get("clear")),
        ("Bossing", profile.get("boss")),
        ("Budget", profile.get("budget")),
        ("Novelty", profile.get("novelty")),
    ]
    rated = [f"{lbl}: {val}/5" for lbl, val in axes if isinstance(val, (int, float))]
    if rated:
        parts.append(f"<p>Ratings — {' · '.join(rated)}</p>")

    flow = build.get("flow") or []
    if flow:
        parts.append("<h2>How it plays</h2><ol>")
        for step in flow:
            if isinstance(step, list) and len(step) == 2:
                parts.append(f"<li><strong>{esc(strip_markup(step[0]))}</strong>: {esc(strip_markup(step[1]))}</li>")
        parts.append("</ol>")

    mechanics = build.get("mechanics") or []
    if mechanics:
        parts.append("<h2>Key mechanics</h2><ul>")
        for m in mechanics:
            parts.append(f"<li>{esc(strip_markup(m))}</li>")
        parts.append("</ul>")

    caveats = build.get("caveats") or []
    if caveats:
        parts.append("<h2>Caveats</h2><ul>")
        for c in caveats:
            parts.append(f"<li>{esc(strip_markup(c))}</li>")
        parts.append("</ul>")

    dg = build.get("deepGuide") or {}
    skills = dg.get("skills") or []
    if skills:
        parts.append("<h2>Skills</h2><ul>")
        for sk in skills:
            gems = ", ".join(sk.get("coreGems") or [])
            role = strip_markup(sk.get("role") or "")
            parts.append(
                f"<li><strong>{esc(sk.get('name') or '')}</strong>"
                + (f" ({esc(role)})" if role else "")
                + (f": {esc(gems)}" if gems else "")
                + "</li>"
            )
        parts.append("</ul>")

    gear = dg.get("gear") or []
    if gear:
        parts.append("<h2>Gear</h2><ul>")
        for gr in gear:
            parts.append(
                f"<li><strong>{esc(gr.get('slot') or '')}</strong>: {esc(strip_markup(gr.get('choice') or ''))}</li>"
            )
        parts.append("</ul>")

    refs = build.get("referenceLinks") or []
    if refs:
        parts.append("<h2>References</h2><ul>")
        for r in refs:
            url = str(r.get("url") or "")
            if url.startswith("https://"):
                parts.append(f'<li><a href="{esc(url)}" style="color:#d8b36a" rel="noopener">{esc(r.get("label") or url)}</a></li>')
        parts.append("</ul>")

    parts.append(
        f'<p><a href="{esc(site_url)}" style="color:#d8b36a">Browse all PoE2 builds</a></p>'
        "</article></main>"
    )
    return "\n".join(p for p in parts if p)


def build_root_index_html(template: str, builds: list[dict], site_url: str) -> str:
    items = []
    for b in builds:
        if b.get("status") == "deprecated":
            continue
        bid = b["id"]
        cls = " / ".join(list(b.get("classes") or []) + list(b.get("ascendancies") or []))
        label = f"{b.get('title') or bid}" + (f" ({cls})" if cls else "")
        items.append(f'<li><a href="./builds/{esc(bid)}/" style="color:#d8b36a">{esc(label)}</a></li>')

    count = len(items)
    static_root = (
        '<main style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;line-height:1.5">'
        "<h1>PoE2 Build Atlas · Conquerors of Wraeclast</h1>"
        f"<p>Explore {count} Path of Exile 2 builds with skill links, passive trees, PoB2 codes, gear notes, and qualitative ratings.</p>"
        f'<ul style="columns:2;gap:24px;list-style:none;padding:0">{"".join(items)}</ul>'
        "</main>"
    )
    out = replace_tag_attr(template, r'<div id="app">.*?</div>', f'<div id="app">{static_root}</div>')
    out = re.sub(
        r"Explore(?:\s+\d+)?\s+Path of Exile 2 builds",
        f"Explore {count} Path of Exile 2 builds",
        out,
    )
    out = replace_tag_attr(
        out,
        r'(<link\s+rel="canonical"\s+href=")[^"]*(")',
        rf'\g<1>{esc(site_url)}\g<2>',
    )
    out = replace_tag_attr(
        out,
        r'(<meta\s+property="og:url"\s+content=")[^"]*(")',
        rf'\g<1>{esc(site_url)}\g<2>',
    )
    out = replace_tag_attr(
        out,
        r'(<meta\s+property="og:image"\s+content=")[^"]*(")',
        rf'\g<1>{esc(site_url)}og-image.png\g<2>',
    )
    out = replace_tag_attr(
        out,
        r'(<meta\s+name="twitter:image"\s+content=")[^"]*(")',
        rf'\g<1>{esc(site_url)}og-image.png\g<2>',
    )
    return out


def build_detail_page(template: str, build: dict, site_url: str) -> str:
    bid = build["id"]
    cls = " / ".join(list(build.get("classes") or []) + list(build.get("ascendancies") or []))
    raw_title = f"{build.get('title') or bid}" + (f" ({cls})" if cls else "") + " · PoE2 Build Atlas"
    raw_desc = truncate_desc(build.get("short") or build.get("statusNote") or build.get("title") or bid)
    canonical = f"{site_url}builds/{bid}/"
    og_image = f"{site_url}og-image.png"
    robots = "noindex,follow" if build.get("status") == "deprecated" else "index,follow"
    updated = str((build.get("provenance") or {}).get("updatedAt") or "")

    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Article",
                "headline": strip_markup(build.get("title") or bid),
                "description": raw_desc,
                "url": canonical,
                "mainEntityOfPage": canonical,
                "isPartOf": {"@type": "WebSite", "name": "PoE2 Build Atlas", "url": site_url},
                **({"dateModified": updated} if updated else {}),
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "PoE2 Build Atlas", "item": site_url},
                    {"@type": "ListItem", "position": 2, "name": strip_markup(build.get("title") or bid), "item": canonical},
                ],
            },
        ],
    }

    doc = template
    # Rewrite relative ./ asset and preload paths to ../../ for /builds/<id>/index.html
    doc = re.sub(r'(\b(?:src|href)=")\./', r'\1../../', doc)
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+name="atlas-base"\s+content=")[^"]*(")',
        r'\g<1>../../\g<2>',
    )
    # Inject atlas-build-id meta right after atlas-base
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+name="atlas-base"\s+content="[^"]*"\s*/>)',
        rf'\1\n    <meta name="atlas-build-id" content="{esc(bid)}" />',
    )
    doc = replace_tag_attr(doc, r"<title>.*?</title>", f"<title>{esc(raw_title)}</title>")
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+name="description"\s+content=")[^"]*(")',
        rf'\g<1>{esc(raw_desc)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+name="robots"\s+content=")[^"]*(")',
        rf'\g<1>{robots}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<link\s+rel="canonical"\s+href=")[^"]*(")',
        rf'\g<1>{esc(canonical)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+property="og:type"\s+content=")[^"]*(")',
        r'\g<1>article\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+property="og:title"\s+content=")[^"]*(")',
        rf'\g<1>{esc(raw_title)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+property="og:description"\s+content=")[^"]*(")',
        rf'\g<1>{esc(raw_desc)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+property="og:url"\s+content=")[^"]*(")',
        rf'\g<1>{esc(canonical)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+property="og:image"\s+content=")[^"]*(")',
        rf'\g<1>{esc(og_image)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+name="twitter:title"\s+content=")[^"]*(")',
        rf'\g<1>{esc(raw_title)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+name="twitter:description"\s+content=")[^"]*(")',
        rf'\g<1>{esc(raw_desc)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'(<meta\s+name="twitter:image"\s+content=")[^"]*(")',
        rf'\g<1>{esc(og_image)}\g<2>',
    )
    doc = replace_tag_attr(
        doc,
        r'<script\s+type="application/ld\+json">.*?</script>',
        f'<script type="application/ld+json">{safe_json_ld(ld)}</script>',
    )
    static_body = render_static_build_html(build, site_url)
    doc = replace_tag_attr(doc, r'<div id="app">.*?</div>', f'<div id="app">{static_body}</div>')
    return doc


def build_sitemap(builds: list[dict], site_url: str, fallback_date: str) -> str:
    urls = [
        f"  <url>\n    <loc>{sax.escape(site_url)}</loc>\n"
        + (f"    <lastmod>{sax.escape(fallback_date)}</lastmod>\n" if fallback_date else "")
        + "    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>"
    ]
    for b in builds:
        if b.get("status") == "deprecated":
            continue
        bid = b["id"]
        loc = f"{site_url}builds/{bid}/"
        lastmod = str((b.get("provenance") or {}).get("updatedAt") or fallback_date)
        prio = "0.8" if b.get("deepGuide") and (b["deepGuide"].get("gear") or b["deepGuide"].get("progression")) else "0.6"
        urls.append(
            f"  <url>\n    <loc>{sax.escape(loc)}</loc>\n"
            + (f"    <lastmod>{sax.escape(lastmod)}</lastmod>\n" if lastmod else "")
            + f"    <changefreq>weekly</changefreq>\n    <priority>{prio}</priority>\n  </url>"
        )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(urls)
        + "\n</urlset>\n"
    )


def main() -> int:
    root = pathlib.Path(__file__).resolve().parent.parent
    dist_dir = root / "dist"
    packs_path = root / "public" / "data" / "packs.json"
    manifest_path = root / "public" / "data" / "manifest.json"
    index_path = dist_dir / "index.html"

    if not index_path.exists():
        print(f"ERROR: {index_path} not found. Run vite build first.", file=sys.stderr)
        return 1

    site_url = normalize_site_url(os.environ.get("SITE_URL") or DEFAULT_SITE_URL)
    template = index_path.read_text(encoding="utf-8")
    packs = json.loads(packs_path.read_text(encoding="utf-8"))
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}

    builds: list[dict] = []
    seen: set[str] = set()
    seo_warnings: list[str] = []
    for pack in packs:
        for b in pack.get("builds") or []:
            bid = str(b.get("id") or "")
            if not SAFE_ID_RE.match(bid):
                raise ValueError(f"Unsafe build id for SEO path: {bid!r}")
            if bid in seen:
                raise ValueError(f"Duplicate build id: {bid!r}")
            seen.add(bid)
            if not strip_markup(b.get("short") or "") and b.get("status") != "deprecated":
                seo_warnings.append(f"Empty short description: {bid}")
            builds.append(b)
    for w in seo_warnings:
        print(f"SEO WARN: {w}", file=sys.stderr)

    fallback_date = ""
    raw_dates = [str((b.get("provenance") or {}).get("updatedAt") or "") for b in builds]
    valid_dates = sorted(d for d in raw_dates if re.match(r"^\d{4}-\d{2}-\d{2}$", d))
    if valid_dates:
        fallback_date = valid_dates[-1]
    elif isinstance(manifest.get("generatedAt"), str):
        fallback_date = manifest["generatedAt"][:10]

    # Write static crawlable root index
    index_path.write_text(build_root_index_html(template, builds, site_url), encoding="utf-8")

    # Write per-build pages
    builds_dir = dist_dir / "builds"
    builds_dir.mkdir(parents=True, exist_ok=True)
    noindex_count = 0
    for b in builds:
        if b.get("status") == "deprecated":
            noindex_count += 1
        out_dir = builds_dir / b["id"]
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.html").write_text(build_detail_page(template, b, site_url), encoding="utf-8")

    # Write sitemap.xml and robots.txt
    sitemap_xml = build_sitemap(builds, site_url, fallback_date)
    (dist_dir / "sitemap.xml").write_text(sitemap_xml, encoding="utf-8")
    (dist_dir / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\n\nSitemap: {site_url}sitemap.xml\n",
        encoding="utf-8",
    )

    sitemap_urls = sitemap_xml.count("<url>")
    print(
        f"SEO OK: {len(builds)} build pages ({noindex_count} noindex), "
        f"{sitemap_urls} sitemap URLs, robots.txt -> {dist_dir}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
