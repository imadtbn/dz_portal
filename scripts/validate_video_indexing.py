from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from pathlib import Path
from bs4 import BeautifulSoup

ROOT = Path('/home/ubuntu/dz_portal')
PROCESS = {
    'pages/process/awlyaa-process.html': '../video/awlyaa-registration.html',
    'pages/process/apostille.html': '../video/apostille-registration.html',
    'pages/process/e-mahata.naftal.html': '../video/naftal-tyres.html',
    'pages/process/arpce.html': '../video/arpce-777.html',
    'pages/process/arpce2.html': '../video/arpce-777.html',
    'pages/process/qassimatouka.html': '../video/qassimatouka-presentation.html',
}
WATCH = [
    'pages/video/awlyaa-registration.html',
    'pages/video/apostille-registration.html',
    'pages/video/naftal-tyres.html',
    'pages/video/arpce-777.html',
    'pages/video/qassimatouka-presentation.html',
    'pages/video/dzds-guide-registration.html',
    'pages/video/dzds-guide.html',
    'pages/video/takwin-registration.html',
]


def graphs(path: Path):
    soup = BeautifulSoup(path.read_text(encoding='utf-8'), 'html.parser')
    found = []
    for script in soup.select('script[type="application/ld+json"]'):
        try:
            found.append(json.loads(script.string or script.get_text()))
        except json.JSONDecodeError as exc:
            raise AssertionError(f'invalid JSON-LD: {path}: {exc}') from exc
    return soup, found


def nodes(data):
    out = []
    for graph in data:
        if isinstance(graph, dict) and isinstance(graph.get('@graph'), list):
            out.extend(graph['@graph'])
        elif isinstance(graph, dict):
            out.append(graph)
    return out


def video_nodes(data):
    return [node for node in nodes(data)
            if 'VideoObject' in (node.get('@type', []) if isinstance(node.get('@type'), list) else [node.get('@type')])]


for rel, watch_href in PROCESS.items():
    path = ROOT / rel
    soup, data = graphs(path)
    assert not soup.find('iframe'), f'process page must not embed video: {rel}'
    assert not video_nodes(data), f'process page must not contain VideoObject: {rel}'
    assert not soup.select_one('meta[property^="og:video"]'), f'process page must not advertise a player: {rel}'
    assert soup.select_one(f'a[href="{watch_href}"]'), f'missing dedicated watch-page link: {rel}'
    assert soup.select_one('link[rel="canonical"]'), f'missing canonical: {rel}'

for rel in WATCH:
    path = ROOT / rel
    soup, data = graphs(path)
    assert soup.select_one('meta[name="robots"][content*="max-video-preview"]'), f'missing video robots: {rel}'
    iframe = soup.select_one('iframe.video-primary-embed')
    assert iframe and iframe.get('src'), f'missing primary watch iframe: {rel}'
    videos = video_nodes(data)
    assert len(videos) == 1, f'expected exactly one VideoObject: {rel}'
    video = videos[0]
    assert video.get('mainEntityOfPage', {}).get('@id', '').endswith('#webpage'), f'missing mainEntityOfPage: {rel}'
    assert video.get('embedUrl') == iframe['src'], f'embedUrl does not match iframe: {rel}'
    assert video.get('thumbnailUrl'), f'missing thumbnailUrl: {rel}'
    assert video.get('uploadDate'), f'missing uploadDate: {rel}'
    assert video.get('potentialAction', {}).get('@type') == 'WatchAction', f'missing WatchAction: {rel}'
    page = next((node for node in nodes(data)
                 if 'WebPage' in (node.get('@type', []) if isinstance(node.get('@type'), list) else [node.get('@type')])), None)
    assert page and page.get('mainEntity', {}).get('@id') == video.get('@id'), f'WebPage mainEntity mismatch: {rel}'

root = ET.parse(ROOT / 'sitemap.xml').getroot()
assert root.tag.endswith('urlset'), 'sitemap root is not urlset'
ns = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9', 'v': 'http://www.google.com/schemas/sitemap-video/1.1'}
entries = root.findall('s:url', ns)
locs = {node.findtext('s:loc', namespaces=ns) for node in entries}
assert len(locs) == len(entries), 'duplicate sitemap locs'
for rel in WATCH:
    url = 'https://imadtbn.github.io/dz_portal/' + rel
    assert url in locs, f'missing sitemap URL: {rel}'
    entry = next(node for node in entries if node.findtext('s:loc', namespaces=ns) == url)
    assert entry.find('v:video', ns) is not None, f'missing video sitemap metadata: {rel}'
for rel in PROCESS:
    url = 'https://imadtbn.github.io/dz_portal/' + rel
    entry = next(node for node in entries if node.findtext('s:loc', namespaces=ns) == url)
    assert entry.find('v:video', ns) is None, f'process page must not carry video sitemap metadata: {rel}'
print(f'validated process_pages={len(PROCESS)} watch_pages={len(WATCH)} sitemap_urls={len(locs)}')
