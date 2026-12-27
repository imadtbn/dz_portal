#!/usr/bin/env python3
"""Single source of truth for canonical, indexable URLs in dz_portal/sitemap.xml."""
from __future__ import annotations

import copy
import json
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlsplit, urlunsplit

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://imadtbn.github.io/dz_portal/"
SITEMAP_PATH = ROOT / "sitemap.xml"
TRIPS_PATH = ROOT / "assets/data/sntf/trips.json"

SM = "http://www.sitemaps.org/schemas/sitemap/0.9"
XHTML = "http://www.w3.org/1999/xhtml"
IMAGE = "http://www.google.com/schemas/sitemap-image/1.1"
VIDEO = "http://www.google.com/schemas/sitemap-video/1.1"
ET.register_namespace("", SM)
ET.register_namespace("xhtml", XHTML)
ET.register_namespace("image", IMAGE)
ET.register_namespace("video", VIDEO)


def q(ns: str, name: str) -> str:
    return f"{{{ns}}}{name}"


def page_url(path: Path) -> str:
    relative = path.relative_to(ROOT).as_posix()
    if relative == "index.html":
        return BASE
    if relative.endswith("/index.html"):
        relative = relative[:-len("index.html")]
    return urljoin(BASE, relative)


def canonical_pages() -> dict[str, tuple[Path, BeautifulSoup]]:
    pages: dict[str, tuple[Path, BeautifulSoup]] = {}
    excluded_parts = {".git", "node_modules", ".venv", "venv", "_site"}
    for path in sorted(ROOT.rglob("*.html")):
        if excluded_parts.intersection(path.parts):
            continue
        soup = BeautifulSoup(path.read_text(encoding="utf-8", errors="ignore"), "html.parser")
        if not soup.head or not soup.title:
            continue
        links = soup.find_all("link", rel=lambda value: value and "canonical" in (value if isinstance(value, str) else " ".join(value)).lower())
        if len(links) != 1 or not links[0].get("href"):
            continue
        canonical = urljoin(BASE, links[0]["href"].strip())
        expected = page_url(path)
        if canonical.rstrip("/") != expected.rstrip("/"):
            continue
        if urlsplit(canonical).netloc != urlsplit(BASE).netloc or not canonical.startswith(BASE):
            continue
        if canonical in pages and pages[canonical][0] != path:
            raise SystemExit(f"Duplicate canonical URL {canonical}: {pages[canonical][0]} and {path}")
        pages[canonical] = (path, soup)

    # sntf-trip.html is a shared rendering shell; only published trip records get query URLs.
    trip_path = ROOT / "sectors/sntf-trip.html"
    if trip_path.is_file():
        soup = BeautifulSoup(trip_path.read_text(encoding="utf-8"), "html.parser")
        data = json.loads(TRIPS_PATH.read_text(encoding="utf-8"))
        seen_ids: set[str] = set()
        for trip in data.get("trips", []):
            trip_id = trip.get("trip_id")
            if not trip_id or trip_id in seen_ids or trip.get("data_status") not in {"source_transcribed", "verified"}:
                continue
            seen_ids.add(trip_id)
            url = page_url(trip_path) + "?" + urlencode({"trip": trip_id})
            pages[url] = (trip_path, soup)
    return pages


def existing_entries() -> dict[str, ET.Element]:
    if not SITEMAP_PATH.exists():
        return {}
    root = ET.parse(SITEMAP_PATH).getroot()
    entries: dict[str, ET.Element] = {}
    for node in root.findall(q(SM, "url")):
        loc = node.findtext(q(SM, "loc"))
        if loc:
            entries[loc] = node
    return entries


def video_object(soup: BeautifulSoup) -> dict | None:
    def walk(value):
        if isinstance(value, dict):
            types = value.get("@type", [])
            if isinstance(types, str):
                types = [types]
            if "VideoObject" in types:
                return value
            for child in value.values():
                found = walk(child)
                if found:
                    return found
        elif isinstance(value, list):
            for child in value:
                found = walk(child)
                if found:
                    return found
        return None

    for script in soup.find_all("script", attrs={"type": "application/ld+json"}):
        try:
            found = walk(json.loads(script.string or script.get_text()))
        except (TypeError, json.JSONDecodeError):
            continue
        if found:
            return found
    return None


def add_video(node: ET.Element, soup: BeautifulSoup) -> None:
    data = video_object(soup)
    if not data:
        return
    video = ET.SubElement(node, q(VIDEO, "video"))
    thumbnail = data.get("thumbnailUrl", "")
    if isinstance(thumbnail, list):
        thumbnail = thumbnail[0] if thumbnail else ""
    for key, value in (("thumbnail_loc", thumbnail), ("title", data.get("name")), ("description", data.get("description"))):
        if value:
            ET.SubElement(video, q(VIDEO, key)).text = str(value)
    upload_date = data.get("uploadDate")
    if upload_date:
        publication_date = str(upload_date)[:10]
        if len(publication_date) == 10:
            ET.SubElement(video, q(VIDEO, "publication_date")).text = publication_date
    player = data.get("embedUrl") or data.get("contentUrl")
    if player:
        item = ET.SubElement(video, q(VIDEO, "player_loc"), {"allow_embed": "yes"})
        item.text = player


def sort_key(url: str) -> tuple[int, str]:
    path = url.removeprefix(BASE).split("?", 1)[0].rstrip("/")
    if not path:
        return (0, path)
    if path.startswith("pages/video/"):
        return (1, path)
    if path.startswith("pages/"):
        return (2, path)
    if path.startswith("sectors/"):
        return (3, path)
    return (4, path)


def build_sitemap(pages: dict[str, tuple[Path, BeautifulSoup]], old: dict[str, ET.Element]) -> str:
    root = ET.Element(q(SM, "urlset"))
    today = date.today().isoformat()
    for url in sorted(pages, key=sort_key):
        path, soup = pages[url]
        previous = old.get(url)
        item = ET.SubElement(root, q(SM, "url"))
        ET.SubElement(item, q(SM, "loc")).text = url
        lastmod = previous.findtext(q(SM, "lastmod")) if previous is not None else None
        ET.SubElement(item, q(SM, "lastmod")).text = lastmod or date.fromtimestamp(path.stat().st_mtime).isoformat() or today
        changefreq = previous.findtext(q(SM, "changefreq")) if previous is not None else None
        priority = previous.findtext(q(SM, "priority")) if previous is not None else None
        ET.SubElement(item, q(SM, "changefreq")).text = changefreq or ("daily" if url == BASE else "weekly")
        ET.SubElement(item, q(SM, "priority")).text = priority or ("1.0" if url == BASE else "0.8")

        if previous is not None:
            for child in previous:
                if child.tag in {q(XHTML, "link"), q(IMAGE, "image")}:
                    item.append(copy.deepcopy(child))
                elif child.tag == q(VIDEO, "video") and path.parent.name == "video" and path.name != "index.html":
                    # Video metadata is rebuilt from the current page's VideoObject below.
                    continue
        is_video_page = path.parent.name == "video" and path.name != "index.html"
        if is_video_page:
            add_video(item, soup)
            # Preserve legacy sitemap metadata only when a video page has no VideoObject.
            if item.find(q(VIDEO, "video")) is None and previous is not None:
                previous_video = previous.find(q(VIDEO, "video"))
                if previous_video is not None:
                    item.append(copy.deepcopy(previous_video))

    ET.indent(root, space="  ")
    header = f'<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generated by scripts/rebuild_indexing_files.py; {today}. Do not edit manually. -->\n'
    return header + ET.tostring(root, encoding="unicode") + "\n"


def main() -> None:
    pages = canonical_pages()
    old = existing_entries()
    content = build_sitemap(pages, old)
    SITEMAP_PATH.write_text(content, encoding="utf-8", newline="\n")
    print(f"Sitemap generated: {len(pages)} unique canonical/indexable URLs; {len(pages) - len(old.keys() & pages.keys())} added; {len(old.keys() - pages.keys())} stale/invalid removed.")


if __name__ == "__main__":
    main()
