const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'assets/css/process-guides.css'), 'utf8');
const processDir = path.join(ROOT, 'pages/process');
const pages = fs.readdirSync(processDir).filter((name) => name.endsWith('.html'));

test('all process pages load the shared guide stylesheet', () => {
    assert.ok(pages.length > 0, 'Expected process guide pages to exist.');
    for (const page of pages) {
        const html = fs.readFileSync(path.join(processDir, page), 'utf8');
        assert.match(html, /assets\/css\/process-guides\.css/, page + ' must load process-guides.css');
    }
});

test('shared process styles cover page sections, official sources, links and responsive tables', () => {
    for (const selector of [
        '.content-area > .section-card',
        '.section-header-card',
        '.official-source-note',
        '.related-content-links',
        '.services-grid',
        '.service-item',
        'table',
        ':focus-visible'
    ]) {
        assert.ok(css.includes(selector), 'Missing shared style coverage: ' + selector);
    }
    assert.match(css, /@media\s*\(max-width:\s*700px\)/);
    assert.match(css, /overflow-x:\s*auto/);
    assert.match(css, /prefers-reduced-motion:\s*reduce/);
});


test('related video sections receive a complete responsive card treatment', () => {
    for (const selector of [
        '.content-area > .related-content-links',
        '.content-area > .related-content-links h2',
        '.content-area > .related-content-links a',
        'min-height: 44px',
        'prefers-reduced-motion: reduce'
    ]) {
        assert.ok(css.includes(selector), 'Missing related-video style: ' + selector);
    }
    const pagesWithRelatedLinks = pages.filter((page) => {
        const html = fs.readFileSync(path.join(processDir, page), 'utf8');
        return /class=["'][^"']*related-content-links/.test(html);
    });
    assert.ok(pagesWithRelatedLinks.length > 0, 'Expected process pages to use related-content-links.');
    for (const page of pagesWithRelatedLinks) {
        const html = fs.readFileSync(path.join(processDir, page), 'utf8');
        assert.match(html, /assets\/css\/process-guides\.css/, page + ' must load the shared related-video styles');
    }
});

test('Facebook video metadata is consistent on the dedicated watch page', () => {
    const processHtml = fs.readFileSync(path.join(processDir, 'e-declaration.html'), 'utf8');
    const processJson = JSON.parse(processHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i)[1]);
    assert.equal(processJson['@graph'].filter((item) => item['@type'] === 'VideoObject').length, 0,
        'The general process guide should link to the dedicated video watch page rather than claim video-watch-page eligibility.');

    const watchHtml = fs.readFileSync(path.join(ROOT, 'pages/video/e-declaration-registration.html'), 'utf8');
    const watchJson = JSON.parse(watchHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i)[1]);
    const video = watchJson['@graph'].find((item) => item['@type'] === 'VideoObject');
    const iframeSrc = watchHtml.match(/<iframe[^>]+src="([^"]+)"/i)[1];
    assert.ok(video, 'Dedicated watch page must include VideoObject structured data.');
    assert.equal(video.embedUrl, iframeSrc, 'embedUrl must match the actual Facebook iframe player URL.');
    assert.equal(video.uploadDate, '2026-12-17T21:28:00+01:00');
    assert.deepEqual(video.thumbnailUrl, ['https://imadtbn.github.io/dz_portal/assets/images/og/og-e-declaration.webp']);
    assert.equal('contentUrl' in video, false, 'Do not retain a stale or non-owned YouTube content URL.');
});
