const assert = require('node:assert/strict');
const { test } = require('node:test');
const { analyzeHtml } = require('../scripts/audit_guide_accessibility');

test('detects missing language, image alt, iframe title and unnamed controls', () => {
    const html = '<html><body><main><h1>عنوان</h1><img src="x.png"><iframe src="x"></iframe><button></button><a href="/x"></a><input id="email"></main></body></html>';
    const codes = analyzeHtml(html).map(item => item.code);
    for (const code of ['html-lang', 'img-alt', 'iframe-title', 'button-name', 'link-name', 'input-label']) {
        assert.ok(codes.includes(code), 'Expected finding: ' + code);
    }
});

test('accepts named elements and decorative images', () => {
    const html = '<html lang="ar" dir="rtl"><body><main><h1>العنوان</h1><img src="x.png" alt=""><iframe title="شرح الخدمة" src="x"></iframe><button aria-label="إغلاق"></button><a href="/x">التفاصيل</a><label for="email">البريد</label><input id="email"></main></body></html>';
    assert.deepEqual(analyzeHtml(html), []);
});

test('reports missing main landmark and multiple primary headings', () => {
    const html = '<html lang="ar"><body><h1>أول</h1><h1>ثان</h1></body></html>';
    const codes = analyzeHtml(html).map(item => item.code);
    assert.ok(codes.includes('main-landmark'));
    assert.ok(codes.includes('h1-count'));
});
