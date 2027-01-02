const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const PAGE = path.join(ROOT, 'pages/video/dzds-guide.html');
const URL = 'https://imadtbn.github.io/dz_portal/pages/video/dzds-guide.html';
const html = fs.readFileSync(PAGE, 'utf8');

function jsonLd() {
    const marker = '<script type="application/ld+json">';
    const start = html.indexOf(marker);
    const end = html.indexOf('</script>', start);
    assert.ok(start >= 0 && end > start, 'JSON-LD block should exist');
    return JSON.parse(html.slice(start + marker.length, end));
}

test('DZDS video page has a focused title, description, canonical and H1', () => {
    assert.ok(html.includes('<title>التسجيل في البوابة الوطنية للخدمات الرقمية DZDS'));
    assert.match(html, /<meta name="description" content="[^"]{100,170}">/);
    assert.ok(html.includes('<link rel="canonical" href="' + URL + '">'));
    assert.ok(html.includes('<h1>كيفية التسجيل في البوابة الوطنية للخدمات الرقمية DZDS</h1>'));
});

test('primary Facebook video embed and VideoObject use the same reel', () => {
    assert.ok(html.includes('facebook.com/reel/1154574480871310'));
    const graph = jsonLd()['@graph'];
    const video = graph.find((node) => node['@type'] === 'VideoObject');
    assert.ok(video);
    assert.ok(video.contentUrl.includes('1154574480871310'));
    assert.ok(video.embedUrl.includes('1154574480871310'));
    assert.equal(video.mainEntityOfPage['@id'], URL + '#webpage');
    assert.equal(video.thumbnailUrl[0], 'https://imadtbn.github.io/dz_portal/assets/images/og/og-dzds-2027.webp');
});

test('guide navigation anchors resolve and obsolete Awlyaa-only copy is absent', () => {
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, 'duplicate IDs found');
    const hrefs = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
    for (const href of hrefs) assert.ok(ids.includes(href), 'broken in-page link: ' + href);
    assert.doesNotMatch(html, /awlyaa-access-guide|ما المقصود بالدخول الموحد SSO/);
    assert.ok(html.includes('id="dzds-register"'));
});

test('responsive player and existing AdSense units remain intact', () => {
    assert.ok(html.includes('aspect-ratio:16/9'));
    assert.ok(html.includes('loading="eager"'));
    for (const slot of ['7867079394', '7319898418', '3143411927']) assert.ok(html.includes('data-ad-slot="' + slot + '"'));
    assert.equal((html.match(/data-ad-slot=/g) || []).length, 3);
    assert.ok(html.includes('ca-pub-5656416032906373'));
});

test('video sitemap and library contain the DZDS watch page exactly once', () => {
    const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
    const hub = fs.readFileSync(path.join(ROOT, 'pages/video/index.html'), 'utf8');
    assert.equal(sitemap.split(URL).length - 1, 1);
    assert.ok(hub.includes(URL));
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/sitemap-data.json'), 'utf8'));
    assert.ok(data.records.some((record) => record.path === 'pages/video/dzds-guide.html'));
});
