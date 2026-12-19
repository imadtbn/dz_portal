const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'pages/video/anpdp-ota-protection.html'), 'utf8');
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const pageUrl = 'https://imadtbn.github.io/dz_portal/pages/video/anpdp-ota-protection.html';
const embedUrl = 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1707445577706620&show_text=false';

function structuredData() {
    const match = html.match(/<script type="application\\/ld\\+json">([\\s\\S]*?)<\\/script>/);
    assert.ok(match, 'JSON-LD block should exist');
    return JSON.parse(match[1]);
}

test('ANPDP watch page metadata consistently targets OTP security, not car-vignette purchase', () => {
    assert.match(html, /<title>رمز OTP:/);
    assert.match(html, /name="description"[^>]*رمز OTP/);
    assert.match(html, /og:title" content="رمز OTP:/);
    assert.match(html, /twitter:title" content="رمز OTP:/);
    assert.doesNotMatch(html, /قسيمتك|قسيمة السيارات|qassimatouka|mfdgi\\.gov\\.dz/i);
});

test('VideoObject upload date and Facebook embed URL match the actual player', () => {
    const data = structuredData();
    const video = data['@graph'].find((item) => item['@type'] === 'VideoObject');
    const page = data['@graph'].find((item) => item['@type'] === 'WebPage');
    assert.ok(video);
    assert.equal(video.uploadDate, '2026-12-18T21:24:00+01:00');
    assert.equal(video.embedUrl, embedUrl);
    assert.equal(video.mainEntityOfPage['@id'], page['@id']);
    assert.equal(page.mainEntity['@id'], video['@id']);
    assert.equal(video.thumbnailUrl[0], 'https://imadtbn.github.io/dz_portal/assets/images/anpdp.png');
    assert.equal(video.contentUrl, undefined);
    assert.match(html, new RegExp('src="' + embedUrl.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&') + '"'));
});

test('OTP guide contains safety steps and official sources', () => {
    assert.match(html, /لا تعطِ رمز OTP لأي شخص/);
    assert.match(html, /ماذا تفعل إذا شاركت الرمز/);
    assert.match(html, /plaintes\\.anpdp\\.dz/);
    assert.match(html, /www\\.mpt\\.gov\\.dz/);
    assert.match(html, /www\\.poste\\.dz/);
});

test('sitemap contains exactly one video entry for the OTP watch page', () => {
    const matches = sitemap.match(new RegExp('<loc>' + pageUrl.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&') + '<\\/loc>', 'g')) || [];
    assert.equal(matches.length, 1);
    const entry = sitemap.match(new RegExp('<url>\\s*<loc>' + pageUrl.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&') + '<\\/loc>[\\s\\S]*?<\\/url>'));
    assert.ok(entry);
    assert.match(entry[0], /<lastmod>2026-12-19<\\/lastmod>/);
    assert.match(entry[0], /<video:thumbnail_loc>/);
    assert.match(entry[0], /<video:player_loc allow_embed="yes">/);
});
