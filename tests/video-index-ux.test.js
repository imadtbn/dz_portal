const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'pages/video/index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'assets/css/video-index.css'), 'utf8');
const script = fs.readFileSync(path.join(ROOT, 'assets/js/video-index.js'), 'utf8');

test('video index loads the dynamic counter and exposes an accessible count target', () => {
    assert.match(html, /data-video-count/);
    assert.match(html, /assets\/js\/video-index\.js/);
});

test('dynamic counter counts unique watch-page URLs, not card instances', () => {
    const counter = { textContent: '' };
    const hrefs = [
        'takwin-registration.html',
        'qassimatouka-presentation.html',
        'takwin-registration.html?source=featured'
    ];
    const links = hrefs.map((href) => ({ getAttribute: () => href }));
    const document = {
        baseURI: 'https://imadtbn.github.io/dz_portal/pages/video/',
        querySelector: () => counter,
        querySelectorAll: () => links
    };

    vm.runInNewContext(script, { document, URL, Intl });
    assert.equal(counter.textContent, new Intl.NumberFormat('ar-DZ').format(2));
});

test('video cards keep both actions on one row and preserve complete thumbnails', () => {
    assert.match(css, /\.video-index-card \.video-index-card-actions\s*\{[^}]*flex-wrap:\s*nowrap/s);
    assert.match(css, /\.video-index-card \.video-index-card-actions a\s*\{[^}]*flex:\s*1 1 0/s);
    assert.match(css, /\.video-index-card-media img\s*\{[^}]*object-fit:\s*contain/s);
    assert.match(css, /grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/);
    assert.match(css, /@media\s*\(max-width:\s*520px\)/);
});


test('card thumbnails scale by intrinsic ratio without forced stretching or hover cropping', () => {
    assert.match(css, /\.video-index-card-media img,\s*\.video-index-featured-media img\s*\{[^}]*width:\s*auto/s);
    assert.match(css, /\.video-index-card-media img,\s*\.video-index-featured-media img\s*\{[^}]*height:\s*auto/s);
    assert.match(css, /\.video-index-card-media img,\s*\.video-index-featured-media img\s*\{[^}]*max-width:\s*100%/s);
    assert.match(css, /\.video-index-card:hover \.video-index-card-media img\s*\{\s*transform:\s*none/s);
});
