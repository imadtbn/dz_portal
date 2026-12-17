const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');

test('process guide styles support readable, narrow RTL layouts and keyboard focus', () => {
    const css = read('assets/css/process-guides.css');
    assert.match(css, /@media\s*\(max-width:\s*700px\)/);
    assert.match(css, /overflow-wrap:\s*anywhere/);
    assert.match(css, /:focus-visible/);
    assert.match(css, /prefers-reduced-motion:\s*reduce/);
    assert.match(css, /min-height:\s*48px/);
});

test('video watch pages keep embeds responsive and controls accessible', () => {
    const css = read('assets/css/video-watch.css');
    assert.match(css, /aspect-ratio:\s*16\s*\/\s*9/);
    assert.match(css, /@media\s*\(max-width:\s*720px\)/);
    assert.match(css, /:focus-visible/);
    assert.match(css, /overflow-wrap:\s*anywhere/);
    assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('video index cards adapt to mobile and retain visible keyboard focus', () => {
    const css = read('assets/css/video-index.css');
    assert.match(css, /@media\s*\(max-width:\s*720px\)/);
    assert.match(css, /@media\s*\(max-width:\s*360px\)/);
    assert.match(css, /\.video-index-card-actions a[^{}]*\{[^}]*min-height:\s*46px/s);
    assert.match(css, /:focus-visible/);
    assert.match(css, /prefers-reduced-motion:\s*reduce/);
});
