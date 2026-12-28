const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const watchHtml = fs.readFileSync(path.join(root, 'pages/video/naftal-tyres.html'), 'utf8');
const processHtml = fs.readFileSync(path.join(root, 'pages/process/e-mahata.naftal.html'), 'utf8');
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const expectedDate = '2026-12-19T19:42:00+01:00';
const videoUrl = 'https://imadtbn.github.io/dz_portal/pages/video/naftal-tyres.html';
const embedUrl = 'https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F1126850973718182&show_text=false';

function graphFrom(html) {
    const marker = '<script type="application/ld+json">';
    const start = html.indexOf(marker);
    assert.notEqual(start, -1, 'JSON-LD block must exist');
    const end = html.indexOf('</script>', start);
    assert.notEqual(end, -1, 'JSON-LD block must close');
    const json = JSON.parse(html.slice(start + marker.length, end));
    return json['@graph'] || [json];
}

function iframeFrom(html) {
    const match = html.match(/<iframe[^>]+src="([^"]+)"/i);
    assert.ok(match, 'dedicated watch page iframe must exist');
    return match[1].replace(/&amp;/g, '&');
}

test('dedicated Naftal video page uses the confirmed ISO 8601 uploadDate with Algeria offset', () => {
    const video = graphFrom(watchHtml).find(item => item['@type'] === 'VideoObject');
    assert.ok(video, 'VideoObject must exist');
    assert.equal(video.uploadDate, expectedDate);
    assert.match(video.uploadDate, /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\+01:00$/);
});

test('Naftal procedure page links to the dedicated watch page without embedding or duplicating video metadata', () => {
    assert.doesNotMatch(processHtml, /<iframe\\b/i);
    assert.doesNotMatch(processHtml, /"@type"\\s*:\\s*"VideoObject"/);
    assert.ok(processHtml.includes('href="../video/naftal-tyres.html"'));
    assert.equal(graphFrom(processHtml).filter(item => item['@type'] === 'VideoObject').length, 0);
});

test('dedicated watch page player, VideoObject and Open Graph URLs match', () => {
    const video = graphFrom(watchHtml).find(item => item['@type'] === 'VideoObject');
    const iframe = iframeFrom(watchHtml);
    assert.equal(video.embedUrl, embedUrl);
    assert.equal(iframe, embedUrl);
    assert.equal(video.mainEntityOfPage['@id'], video['@id'].replace(/#video$/, '#webpage'));
    assert.equal(video.contentUrl, undefined, 'Facebook post URL is not a direct video file URL');
    const og = watchHtml.match(/<meta\\s+property="og:video"\\s+content="([^"]+)"/i);
    assert.ok(og);
    assert.equal(og[1].replace(/&amp;/g, '&'), embedUrl);
});

test('sitemap lists the watch page once with its matching Facebook player and refreshed lastmod', () => {
    const matches = sitemap.split('<loc>' + videoUrl + '</loc>').length - 1;
    assert.equal(matches, 1);
    const videoEntry = sitemap.split('<url>').find(entry => entry.includes('<loc>' + videoUrl + '</loc>'));
    assert.ok(videoEntry);
    assert.ok(videoEntry.includes('<lastmod>2026-12-28</lastmod>'));
    assert.ok(videoEntry.includes('<video:player_loc allow_embed="yes">' + embedUrl.replace(/&/g, '&amp;') + '</video:player_loc>'));
    const processEntry = sitemap.split('<url>').find(entry => entry.includes('<loc>https://imadtbn.github.io/dz_portal/pages/process/e-mahata.naftal.html</loc>'));
    assert.ok(processEntry);
    assert.ok(processEntry.includes('<lastmod>2026-12-28</lastmod>'));
    assert.ok(!processEntry.includes('<video:video>'));
});
