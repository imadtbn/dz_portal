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
