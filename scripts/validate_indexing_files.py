#!/usr/bin/env python3
"""Validate canonical sitemap coverage and the active robots policy."""
from __future__ import annotations

import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urljoin

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://imadtbn.github.io/dz_portal/"
SM = "http://www.sitemaps.org/schemas/sitemap/0.9"
VIDEO = "http://www.google.com/schemas/sitemap-video/1.1"
# This page has a visible Facebook player but its original publication timestamp is not verified;
# keep it outside VideoObject/video-sitemap validation until that source date is confirmed.
VIDEO_SCHEMA_OPTIONAL = {"pages/video/demande-cheques.html"}


def fail(message: str) -> None:
    raise SystemExit(f"FAIL: {message}")


def page_url(path: Path) -> str:
    relative = path.relative_to(ROOT).as_posix()
    if relative == "index.html":
        return BASE
    if relative.endswith("/index.html"):
        relative = relative[:-len("index.html")]
    return urljoin(BASE, relative)


def canonical_pages() -> dict[str, Path]:
    pages: dict[str, Path] = {}
    excluded = {".git", "node_modules", ".venv", "venv", "_site"}
    for path in ROOT.rglob("*.html"):
        if excluded.intersection(path.parts):
            continue
        soup = BeautifulSoup(path.read_text(encoding="utf-8", errors="ignore"), "html.parser")
        if not soup.head or not soup.title:
            continue
        robots_meta = soup.find_all("meta", attrs={"name": ["robots", "googlebot", "bingbot"]})
        if any("noindex" in (meta.get("content") or "").lower() for meta in robots_meta):
            fail(f"noindex directive found in public HTML page: {path}")
        links = soup.find_all("link", rel=lambda value: value and "canonical" in (value if isinstance(value, str) else " ".join(value)).lower())
        if len(links) != 1 or not links[0].get("href"):
            continue
        canonical = urljoin(BASE, links[0]["href"].strip())
        if canonical.rstrip("/") == page_url(path).rstrip("/") and canonical.startswith(BASE):
            pages[canonical] = path

    trip_file = ROOT / "sectors/sntf-trip.html"
    if trip_file.exists():
        import json
        data = json.loads((ROOT / "assets/data/sntf/trips.json").read_text(encoding="utf-8"))
        for trip in data.get("trips", []):
            if trip.get("trip_id") and trip.get("data_status") in {"source_transcribed", "verified"}:
                pages[page_url(trip_file) + "?trip=" + __import__("urllib.parse").parse.quote(trip["trip_id"], safe="")] = trip_file
    return pages


def main() -> None:
    expected = canonical_pages()
    root = ET.parse(ROOT / "sitemap.xml").getroot()
    nodes = root.findall(f"{{{SM}}}url")
    urls = [node.findtext(f"{{{SM}}}loc") for node in nodes]
    urls = [url for url in urls if url]
    if len(urls) != len(set(urls)):
        fail("duplicate loc values in sitemap")
    if set(urls) != set(expected):
        missing = sorted(set(expected) - set(urls))
        stale = sorted(set(urls) - set(expected))
        fail(f"sitemap coverage mismatch: expected={len(expected)} actual={len(urls)} missing={missing[:8]} stale={stale[:8]}")
    for url, path in expected.items():
        if not url.startswith(BASE):
            fail(f"URL outside GitHub Pages project base: {url}")
        if "?" in url and path.name != "sntf-trip.html":
            fail(f"unexpected query URL: {url}")
        if "Untitled-1.html" in url:
            fail("removed dead URL is still in sitemap")
    robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
    if "User-agent: *" not in robots or f"Sitemap: {BASE}sitemap.xml" not in robots:
        fail("robots.txt is missing the wildcard group or canonical sitemap declaration")
    directives = [line.strip().lower() for line in robots.splitlines() if line.strip() and not line.lstrip().startswith("#")]
    if "allow: /" not in directives or any(line.startswith("disallow:") for line in directives):
        fail("robots.txt must allow all paths without Disallow rules")
    for node in nodes:
        loc = node.findtext(f"{{{SM}}}loc")
        path = expected.get(loc)
        has_video = node.find(f"{{{VIDEO}}}video") is not None
        if path:
            raw = path.read_text(encoding="utf-8", errors="ignore")
            soup = BeautifulSoup(raw, "html.parser")
            has_video_object = "VideoObject" in raw
            has_primary_player = soup.select_one("iframe.video-primary-embed") is not None
            is_video_watch_page = path.parent.name == "video" and path.name != "index.html" and path.relative_to(ROOT).as_posix() not in VIDEO_SCHEMA_OPTIONAL and (has_primary_player or has_video_object)
            if is_video_watch_page and (not has_video_object or not has_video):
                fail(f"dedicated watch page lacks matching VideoObject/sitemap metadata: {path}")
            if has_video_object and not has_primary_player:
                fail(f"VideoObject exists without a visible primary player: {path}")
            if has_video and not is_video_watch_page:
                fail(f"video sitemap metadata attached to a non-watch page: {loc}")
    print(f"PASS: {len(expected)} canonical/indexable URLs; unique sitemap entries; query URLs crawlable; robots policy valid.")


if __name__ == "__main__":
    main()
