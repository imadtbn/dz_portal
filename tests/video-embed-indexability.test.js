const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const cases = [
    ['pages/process/e-mahata.naftal.html', 'pages/video/naftal-tyres.html', 'https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F1126850973718182&show_text=false'],
    ['pages/process/awlyaa-process.html', 'pages/video/awlyaa-registration.html', 'https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F1480176757550657&show_text=false'],
    ['pages/process/arpce2.html', 'pages/video/arpce-777.html', 'https://www.youtube.com/embed/opO1dEXGFDw'],
    ['pages/process/arpce.html', 'pages/video/arpce-777.html', 'https://www.youtube.com/embed/opO1dEXGFDw'],
    ['pages/process/qassimatouka.html', 'pages/video/qassimatouka-presentation.html', 'https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F41117648077848702&show_text=false'],
    ['pages/process/apostille.html', 'pages/video/apostille-registration.html', 'https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F2396829551117395&show_text=false']
];

function read(relativePath) {
    return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function graphFrom(html) {
    const match = html.match(/<script type="application\\/ld\\+json">([\\s\\S]*?)<\\/script>/i);
    assert.ok(match, 'JSON-LD block should exist');
    return JSON.parse(match[1])['@graph'] || [];
}

function normalizedIframe(html) {
    const match = html.match(/<iframe\\b[^>]*\\bsrc="([^"]+)"/i);
    assert.ok(match, 'watch page must expose an iframe in the initial HTML');
    return match[1].replace(/&amp;/g, '&');
}

for (const [processPath, watchPath, expectedSrc] of cases) {
    test(`${processPath} links to a dedicated watch page without embedding a duplicate player`, () => {
        const html = read(processPath);
        assert.doesNotMatch(html, /<iframe\\b/i, 'process page must not embed the video');
        assert.doesNotMatch(html, /"@type"\\s*:\\s*"VideoObject"/, 'process page must not claim video rich-result eligibility');
        assert.doesNotMatch(html, /property="og:video/, 'process page must not expose video Open Graph player metadata');
        assert.ok(html.includes(`href="../video/${path.basename(watchPath)}"`), 'process page must link to its dedicated watch page');
    });

    test(`${watchPath} exposes one primary player and matching VideoObject metadata`, () => {
        const html = read(watchPath);
        const iframe = normalizedIframe(html);
        assert.equal(iframe, expectedSrc, 'watch iframe must use the expected player URL');
        const videos = graphFrom(html).filter((node) => node['@type'] === 'VideoObject');
        assert.equal(videos.length, 1, 'dedicated watch page must contain exactly one VideoObject');
        assert.equal(videos[0].embedUrl, iframe, 'VideoObject.embedUrl must match the visible iframe');
        assert.equal(videos[0].mainEntityOfPage['@id'], videos[0]['@id'].replace(/#video$/, '#webpage'));
        assert.equal(videos[0].contentUrl, undefined, 'social post URLs are not direct video-file URLs');
        const og = html.match(/<meta\\s+property="og:video"\\s+content="([^"]+)"/i);
        assert.ok(og, 'watch page must expose Open Graph video metadata');
        assert.equal(og[1].replace(/&amp;/g, '&'), iframe, 'Open Graph player URL must match the iframe');
    });
}

// e-declaration was not part of this remediation batch; retain its existing behavior.
test('unrelated e-declaration process page keeps its existing embed until its own remediation', () => {
    const html = read('pages/process/e-declaration.html');
    assert.ok(html.includes('<iframe'));
    assert.ok(html.includes('1468235204944083'));
});
