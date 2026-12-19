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
    const marker = '<script type="application/ld+json">';
    const start = html.indexOf(marker);
    assert.notEqual(start, -1, 'JSON-LD block should exist');
    const end = html.indexOf('</script>', start);
    assert.notEqual(end, -1, 'JSON-LD block should close');
    return JSON.parse(html.slice(start + marker.length, end));
}

test('ANPDP watch page metadata consistently targets OTP security, not car-vignette purchase', () => {
    assert.ok(html.includes('<title>رمز OTP:'));
    assert.ok(html.includes('name="description"'));
    assert.ok(html.includes('og:title" content="رمز OTP:'));
    assert.ok(html.includes('twitter:title" content="رمز OTP:'));
    for (const staleTerm of ['قسيمتك', 'قسيمة السيارات', 'qassimatouka', 'mfdgi.gov.dz']) {
        assert.equal(html.includes(staleTerm), false, 'stale car-vignette term remains: ' + staleTerm);
    }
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
    assert.ok(html.includes('src="' + embedUrl + '"'), 'iframe source should match VideoObject.embedUrl');
});

test('OTP guide contains practical safety steps and official sources', () => {
    assert.ok(html.includes('لا تعطِ رمز OTP لأي شخص'));
    assert.ok(html.includes('ماذا تفعل إذا شاركت الرمز'));
    assert.ok(html.includes('https://plaintes.anpdp.dz/notice_ar.php'));
    assert.ok(html.includes('https://www.mpt.gov.dz/lancement-dune-campagne-nationale-de-sensibilisation-sur-lescroquerie-en-ligne/'));
    assert.ok(html.includes('https://www.poste.dz/uploads/print/presentation_bi_kouli_2024_fr.pdf') === false);
    assert.ok(html.includes('https://www.poste.dz/uploads/print/presentation_bi_kouli_2024_fr.pdf') === false);
    assert.ok(html.includes('https://www.poste.dz/uploads/print/presentation_bi_kouli_aman_2024_fr.pdf'));
});

test('sitemap contains exactly one video entry for the OTP watch page', () => {
    const loc = '<loc>' + pageUrl + '</loc>';
    assert.equal(sitemap.split(loc).length - 1, 1);
    const start = sitemap.indexOf(loc);
    const entryStart = sitemap.lastIndexOf('<url>', start);
    const entryEnd = sitemap.indexOf('</url>', start);
    assert.notEqual(entryStart, -1);
    assert.notEqual(entryEnd, -1);
    const entry = sitemap.slice(entryStart, entryEnd + '</url>'.length);
    assert.ok(entry.includes('<lastmod>2026-12-19</lastmod>'));
    assert.ok(entry.includes('<video:thumbnail_loc>'));
    assert.ok(entry.includes('<video:player_loc allow_embed="yes">'));
});
