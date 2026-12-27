const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const PAGE_PATH = 'pages/video/wassit-registration.html';
const PAGE_URL = 'https://imadtbn.github.io/dz_portal/' + PAGE_PATH;
const THUMB_URL = 'https://imadtbn.github.io/dz_portal/assets/images/wassit-video-thumbnail.svg';
const EMBED_URL = 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1740525107772768&width=1280&show_text=false&height=720';
const TITLE = 'شرح فتح حساب وإيداع عريضة لدى وسيط الجمهورية في الجزائر | فيديو توضيحي';
const DESCRIPTION = 'شاهد شرحًا مرئيًا لطريقة فتح حساب في بوابة وسيط الجمهورية بالجزائر وإيداع عريضة أو شكوى ضد إدارة عمومية، مع التعرف على متابعة الملف عبر wassit.dz.';
const read = relative => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const html = read(PAGE_PATH);

function jsonLd() {
    const marker = '<script type="application/ld+json">';
    const start = html.indexOf(marker);
    const end = html.indexOf('</script>', start);
    assert.ok(start >= 0 && end > start, 'JSON-LD block must exist');
    return JSON.parse(html.slice(start + marker.length, end));
}
function meta(attr, key) {
    const match = html.match(new RegExp('<meta ' + attr + '="' + key + '"\\s+content="([^"]*)"'));
    return match && match[1];
}
function videoEntry(xml) {
    const marker = '<loc>' + PAGE_URL + '</loc>';
    const at = xml.indexOf(marker);
    assert.ok(at >= 0, 'Wassit watch page must exist in sitemap');
    const start = xml.lastIndexOf('<url>', at);
    const end = xml.indexOf('</url>', at) + 6;
    return xml.slice(start, end);
}

test('Wassit watch page has focused title, description and canonical URL', () => {
    assert.ok(html.includes('<title>' + TITLE + '</title>'));
    assert.equal(meta('name', 'description'), DESCRIPTION);
    assert.ok(DESCRIPTION.length >= 120 && DESCRIPTION.length <= 160);
    assert.equal(meta('property', 'og:title'), TITLE);
    assert.equal(meta('property', 'og:description'), DESCRIPTION);
    assert.equal(meta('name', 'twitter:title'), TITLE);
    assert.equal(meta('name', 'twitter:description'), DESCRIPTION);
    assert.equal(meta('property', 'og:url'), PAGE_URL);
    assert.ok(html.includes('<link rel="canonical" href="' + PAGE_URL + '">'));
    assert.equal((html.match(/<h1\b/gi) || []).length, 1);
    assert.ok(html.includes('<h1>شرح فتح حساب وإيداع عريضة لدى وسيط الجمهورية</h1>'));
    assert.doesNotMatch(html, /شرح شرح|كيفية شرح طريقة/);
});

test('VideoObject uses a stable thumbnail and valid original upload timestamp', () => {
    const graph = jsonLd()['@graph'];
    const page = graph.find(node => node['@type'] === 'WebPage');
    const video = graph.find(node => node['@type'] === 'VideoObject');
    assert.ok(page && video);
    assert.equal(page.mainEntity['@id'], video['@id']);
    assert.equal(video.mainEntityOfPage['@id'], page['@id']);
    assert.deepEqual(video.thumbnailUrl, [THUMB_URL]);
    assert.equal(video.uploadDate, '2026-08-19T00:08:55+01:00');
    assert.match(video.uploadDate, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+01:00$/);
    assert.equal(video.embedUrl, EMBED_URL);
    assert.equal(video.contentUrl, undefined, 'Facebook Reel permalink is not a direct media file URL');
    assert.equal(video.duration, 'PT1M40S');
    assert.equal(page.dateModified, '2026-12-27T09:26:38+01:00');
    assert.equal(page.primaryImageOfPage.url, THUMB_URL);
});

test('thumbnail is a stable 16:9 SVG and player iframe is lazy-loaded', () => {
    const svg = read('assets/images/wassit-video-thumbnail.svg');
    assert.ok(svg.includes('width="1280" height="720"'));
    assert.ok(svg.includes('شرح إيداع عريضة'));
    assert.ok(html.includes('wassit-video-thumbnail.svg'));
    assert.match(html, /<iframe class="video-primary-embed"[\s\S]*?loading="lazy"/);
    assert.ok(html.includes('width="1280" height="720"'));
    assert.ok(html.includes('strict-origin-when-cross-origin'));
});

test('Open Graph exposes the video thumbnail and keeps a compatible PNG social image', () => {
    assert.equal(meta('property', 'og:image'), 'https://imadtbn.github.io/dz_portal/assets/images/wassit.png');
    assert.equal(meta('property', 'og:video:image'), THUMB_URL);
    assert.equal(meta('property', 'og:image:type'), 'image/png');
    assert.equal(meta('property', 'og:image:secure_url'), meta('property', 'og:image'));
    assert.equal(meta('name', 'twitter:card'), 'summary_large_image');
    assert.equal(meta('name', 'twitter:image'), meta('property', 'og:image'));
    assert.equal(meta('property', 'og:video:duration'), '100');
});

test('video library includes Wassit with matching visible card and structured list count', () => {
    const hub = read('pages/video/index.html');
    assert.ok(hub.includes('href="wassit-registration.html"'));
    assert.ok(hub.includes('شرح فتح حساب وإيداع عريضة لدى وسيط الجمهورية'));
    const match = hub.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(match);
    const list = JSON.parse(match[1])['@graph'].find(node => node['@type'] === 'ItemList');
    assert.equal(list.numberOfItems, 15);
    assert.equal(list.itemListElement.length, 15);
    assert.ok(list.itemListElement.some(item => item.url === PAGE_URL));
    assert.equal((hub.match(/<article class="video-index-card">/g) || []).length, 14);
    const mediaLinks = [...hub.matchAll(/class="(?:video-index-featured-media|video-index-card-media)" href="([^"]+)"/g)].map(match => match[1]);
    assert.equal(mediaLinks.length, 15);
    assert.equal(new Set(mediaLinks).size, 15);
    assert.ok(hub.includes('<strong data-video-count aria-live="polite">15</strong>'));
});

test('video sitemap matches VideoObject and rebuild logic refreshes stale metadata', () => {
    const entry = videoEntry(read('sitemap.xml'));
    assert.ok(entry.includes('<lastmod>2026-12-27</lastmod>'));
    assert.ok(entry.includes('<video:thumbnail_loc>' + THUMB_URL + '</video:thumbnail_loc>'));
    assert.ok(entry.includes('<video:title>' + TITLE + '</video:title>'));
    assert.ok(entry.includes('<video:description>' + DESCRIPTION + '</video:description>'));
    assert.ok(entry.includes('<video:publication_date>2026-08-19</video:publication_date>'));
    assert.ok(entry.includes('<video:player_loc allow_embed="yes">' + EMBED_URL.replace(/&/g, '&amp;') + '</video:player_loc>'));
    const script = read('scripts/rebuild_indexing_files.py');
    assert.ok(script.includes('Video metadata is rebuilt from the current page'));
    assert.ok(script.includes('add_video(item, soup)'));
});

test('page links back to the sector and preserves existing AdSense units', () => {
    assert.ok(html.includes('href="../../sectors/wassit.html"'));
    const slots = [...html.matchAll(/data-ad-slot="(\d+)"/g)].map(match => match[1]);
    assert.deepEqual(slots, ['7867079394', '7319898418', '3143411927']);
    assert.ok(html.includes('ca-pub-5656416032906373'));
});
