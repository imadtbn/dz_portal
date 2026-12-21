const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const cases = [
    ['pages/process/e-mahata.naftal.html', 'pages/video/naftal-tyres.html', 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1126850973718182&show_text=false'],
    ['pages/process/e-declaration.html', 'pages/video/e-declaration-registration.html', 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1468235204944083&show_text=false'],
    ['pages/process/awlyaa-process.html', 'pages/video/awlyaa-registration.html', 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1480176757550657&show_text=false'],
    ['pages/process/arpce2.html', 'pages/video/arpce-777.html', 'https://www.youtube.com/embed/opO1dEXGFDw'],
    ['pages/process/arpce.html', 'pages/video/arpce-777.html', 'https://www.youtube.com/embed/opO1dEXGFDw'],
    ['pages/process/qassimatouka.html', 'pages/video/qassimatouka-presentation.html', 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/41117648077848702&show_text=false'],
    ['pages/process/apostille.html', 'pages/video/apostille-registration.html', 'https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/2396829551117395&show_text=false']
];

function read(relativePath) {
    return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

for (const [processPath, watchPath, expectedSrc] of cases) {
    test(`${processPath} exposes its video iframe in the initial HTML`, () => {
        const html = read(processPath);
        assert.ok(html.includes('<iframe'), 'process page must contain an iframe');
        assert.ok(html.includes(`src="${expectedSrc}"`), 'process iframe must use the expected player URL');
        assert.doesNotMatch(html, /<template[^>]*data-video-embed/, 'video must not be hidden in a template');
    });

    test(`${watchPath} exposes its primary video iframe in the initial HTML`, () => {
        const html = read(watchPath);
        assert.ok(html.includes('<iframe'), 'dedicated watch page must contain an iframe');
        assert.ok(html.includes(`src="${expectedSrc}"`), 'watch-page iframe must use the expected player URL');
        assert.doesNotMatch(html, /<template[^>]*data-video-embed/, 'primary video must not be hidden in a template');
    });
}
