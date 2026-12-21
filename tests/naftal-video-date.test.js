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
const embedUrl = 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1126850973718182&show_text=false';

function graphFrom(html) {
    const marker = '<script type="application/ld+json">';
    const start = html.indexOf(marker);
    assert.notEqual(start, -1, 'JSON-LD block must exist');
    const end = html.indexOf('</script>', start);
    assert.notEqual(end, -1, 'JSON-LD block must close');
    const json = JSON.parse(html.slice(start + marker.length, end));
    return json['@graph'] || [json];
}

test('dedicated Naftal video page uses the confirmed ISO 8601 uploadDate with Algeria offset', () => {
    const video = graphFrom(watchHtml).find(item => item['@type'] === 'VideoObject');
    assert.ok(video, 'VideoObject must exist');
    assert.equal(video.uploadDate, expectedDate);
    assert.match(video.uploadDate, /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\+01:00$/);
});

test('process page and dedicated watch page describe the same Facebook player and upload date', () => {
    const video = graphFrom(processHtml).find(item => item['@type'] === 'VideoObject');
    assert.ok(video, 'process page VideoObject must exist');
    assert.equal(video.uploadDate, expectedDate);
    assert.equal(video.embedUrl, embedUrl);
    const watchVideo = graphFrom(watchHtml).find(item => item['@type'] === 'VideoObject');
    assert.equal(watchVideo.embedUrl, embedUrl);
    assert.ok(watchHtml.includes('src="' + embedUrl + '"'), 'embedUrl must match the iframe source');
    assert.equal(watchVideo.contentUrl, undefined, 'Facebook post URL is not a direct video file URL');
});

test('sitemap uses the matching Facebook player and refreshed modification dates', () => {
    const videoEntry = sitemap.split('<url>').find(entry => entry.includes('<loc>' + videoUrl + '</loc>'));
    assert.ok(videoEntry, 'dedicated watch page must be listed in sitemap');
    assert.ok(videoEntry.includes('<lastmod>2026-12-21</lastmod>'));
    assert.ok(videoEntry.includes('<video:player_loc allow_embed="yes">' + embedUrl.replace(/&/g, '&amp;') + '</video:player_loc>'));
    const processEntry = sitemap.split('<url>').find(entry => entry.includes('<loc>https://imadtbn.github.io/dz_portal/pages/process/e-mahata.naftal.html</loc>'));
    assert.ok(processEntry);
    assert.ok(processEntry.includes('<lastmod>2026-12-21</lastmod>'));
});
