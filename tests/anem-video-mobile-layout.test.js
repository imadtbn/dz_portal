const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const PAGE = fs.readFileSync(path.join(ROOT, 'pages/video/anem-registration.html'), 'utf8');

test('ANEM video keeps its responsive desktop 16:9 player and enlarged mobile 4:3 viewport', () => {
    assert.ok(PAGE.includes('aspect-ratio: 16 / 9'));
    assert.ok(PAGE.includes('aspect-ratio: 4 / 3'));
    assert.ok(PAGE.includes('max-width: 1040px'));
    assert.ok(PAGE.includes('max-height: min(72vh, 420px)'));
    assert.ok(PAGE.includes('orientation: landscape'));
    assert.ok(PAGE.includes('width: 100%'));
    assert.ok(PAGE.includes('height: 100%'));
    assert.ok(PAGE.includes('min-height: 0'));
});

test('ANEM mobile layout stacks action links and guide cards without fixed-width columns', () => {
    assert.ok(PAGE.includes('grid-template-columns: 1fr'));
    assert.ok(PAGE.includes('.anem-guide__cards'));
    assert.ok(PAGE.includes('width: calc(100% - 20px)'));
    assert.ok(PAGE.includes('overflow-wrap: anywhere'));
});

test('ANEM page retains its primary Facebook reel, SEO identity and existing ad slots', () => {
    assert.ok(PAGE.includes('1972295413747229'));
    assert.ok(PAGE.includes('rel="canonical" href="https://imadtbn.github.io/dz_portal/pages/video/anem-registration.html"'));
    assert.ok(PAGE.includes('"@type": "VideoObject"'));
    const slots = [...PAGE.matchAll(/data-ad-slot="(\d+)"/g)].map((match) => match[1]);
    assert.deepEqual(slots, ['7867079394', '7319898418', '3143411927']);
    assert.ok(PAGE.includes('ca-pub-5656416032906373'));
    assert.ok(PAGE.includes('G-4BCWP0498L'));
});
