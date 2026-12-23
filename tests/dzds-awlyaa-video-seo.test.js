const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const PAGE_PATH = 'pages/video/dzds-guide-registration.html';
const PAGE_URL = 'https://imadtbn.github.io/dz_portal/' + PAGE_PATH;
const EMBED_URL = 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1703859208069564&show_text=false';

function pageData() {
    const html = read(PAGE_PATH);
    const marker = '<script type="application/ld+json">';
    const start = html.indexOf(marker);
    assert.notEqual(start, -1, 'watch page JSON-LD should exist');
    const end = html.indexOf('</script>', start);
    assert.notEqual(end, -1, 'watch page JSON-LD should close');
    return { html, data: JSON.parse(html.slice(start + marker.length, end)) };
}

test('DZDS watch page title, description, canonical and visible heading target SSO access', () => {
    const { html } = pageData();
    assert.match(html, /<title>الدخول إلى فضاء الأولياء عبر DZDS \| شرح الدخول الموحد SSO<\/title>/);
    assert.match(html, /name="description" content="[^"]{100,160}"/);
    assert.ok(html.includes('<link rel="canonical" href="' + PAGE_URL + '">'));
    assert.equal((html.match(/<h1\b/gi) || []).length, 1);
    assert.match(html, /الدخول الموحد SSO/);
    assert.doesNotMatch(html, /طريقة التسجيل في فضاء الأولياء 2026 خطوة بخطوةكيفية/);
});

test('VideoObject and primary iframe refer to the same Facebook reel', () => {
    const { html, data } = pageData();
    const graph = data['@graph'];
    const page = graph.find((node) => node['@type'] === 'WebPage');
    const video = graph.find((node) => node['@type'] === 'VideoObject');
    assert.ok(page);
    assert.ok(video);
    assert.equal(page.mainEntity['@id'], video['@id']);
    assert.equal(video.mainEntityOfPage['@id'], page['@id']);
    assert.equal(video.embedUrl, EMBED_URL);
    assert.equal(video.contentUrl, 'https://www.facebook.com/reel/1703859208069564');
    assert.equal(video.uploadDate, '2026-12-23T08:19:26+00:00');
    assert.match(html, /<iframe class="video-primary-embed"[\s\S]*?src="https:\/\/www\.facebook\.com\/plugins\/video\.php\?href=https:\/\/www\.facebook\.com\/reel\/1703859208069564&amp;show_text=false"/);
});

test('guide distinguishes DZDS SSO from direct Awlyaa access and cites official routes', () => {
    const { html } = pageData();
    assert.ok(html.includes('https://dzds.dz/'));
    assert.ok(html.includes('https://awlyaa.education.dz/'));
    assert.ok(html.includes('https://www.aps.dz/algerie/education-et-technologie/mu18nxen-'));
    assert.ok(html.includes('https://www.aps.dz/algerie/education-et-technologie/mtrc96j9-'));
    assert.ok(html.includes('إذا لم يكن لديك حساب في فضاء الأولياء'));
    assert.ok(html.includes('لا تشارك كلمة المرور'));
});

test('watch page preserves its existing AdSense slots and responsive video layout', () => {
    const { html } = pageData();
    const slots = [...html.matchAll(/data-ad-slot="(\d+)"/g)].map((match) => match[1]);
    assert.deepEqual(slots, ['7867079394', '7319898418', '3143411927']);
    assert.ok(html.includes('ca-pub-5656416032906373'));
    assert.ok(html.includes('assets/js/ads-stability.js'));
    assert.ok(html.includes('assets/css/ads-stability.css'));
    assert.ok(html.includes('aspect-ratio: 16 / 9'));
    assert.ok(html.includes('href="../../manifest.json"'));
});

test('video sitemap and video hub expose one matching entry for the SSO watch page', () => {
    const sitemap = read('sitemap.xml');
    const occurrences = sitemap.split('<loc>' + PAGE_URL + '</loc>').length - 1;
    assert.equal(occurrences, 1);
    const start = sitemap.indexOf('<loc>' + PAGE_URL + '</loc>');
    const entryStart = sitemap.lastIndexOf('<url>', start);
    const entryEnd = sitemap.indexOf('</url>', start);
    const entry = sitemap.slice(entryStart, entryEnd + '</url>'.length);
    assert.ok(entry.includes('الدخول إلى فضاء الأولياء عبر DZDS باستخدام الدخول الموحد SSO'));
    assert.ok(entry.includes('1703859208069564'));
    assert.ok(!entry.includes('1191058223375239'));

    const hub = read('pages/video/index.html');
    assert.ok(hub.includes('href="dzds-guide-registration.html"'));
    const hubData = JSON.parse(hub.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const list = hubData['@graph'].find((node) => node['@type'] === 'ItemList');
    assert.equal(list.numberOfItems, 12);
    assert.ok(list.itemListElement.some((item) => item.url === PAGE_URL));

    const sitemapData = JSON.parse(read('assets/data/sitemap-data.json'));
    assert.ok(sitemapData.records.some((item) => item.path === PAGE_PATH && item.status === 'displayable'));
});
