const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const PAGE_URL = 'https://imadtbn.github.io/dz_portal/sectors/wassit.html';
const VIDEO_URL = 'https://imadtbn.github.io/dz_portal/pages/video/wassit-registration.html';
const html = fs.readFileSync(path.join(ROOT, 'sectors/wassit.html'), 'utf8');

function graph() {
    const marker = '<script type="application/ld+json">';
    const start = html.indexOf(marker);
    const end = html.indexOf('</script>', start);
    assert.ok(start >= 0 && end > start, 'sector JSON-LD must exist');
    return JSON.parse(html.slice(start + marker.length, end))['@graph'];
}
function meta(key) {
    const match = html.match(new RegExp('<meta (?:property|name)="' + key + '"\\s+content="([^"]*)"'));
    return match && match[1];
}

test('Wassit sector metadata is unique, canonical and indexable', () => {
    assert.ok(html.includes('<title>بوابة وسيط الجمهورية لإيداع العرائض ومتابعتها | الجزائر</title>'));
    assert.equal((html.match(/<meta name="description"/g) || []).length, 1);
    assert.ok(meta('description').length >= 120 && meta('description').length <= 160);
    assert.ok(html.includes('<link rel="canonical" href="' + PAGE_URL + '">'));
    assert.ok(html.includes('<meta name="robots" content="index, follow'));
    assert.ok(graph().some(node => node['@type'] === 'WebPage' && node.dateModified === '2026-12-27T09:26:38+01:00'));
    assert.equal((html.match(/<h1\b/gi) || []).length, 1);
});
test('Wassit ItemList count matches three official service entries', () => {
    const list = graph().find(node => node['@type'] === 'ItemList');
    assert.ok(list);
    assert.equal(list.numberOfItems, 3);
    assert.equal(list.itemListElement.length, 3);
    assert.deepEqual(list.itemListElement.map(item => item.position), [1, 2, 3]);
    assert.ok(list.itemListElement.every(item => /^https:\/\//.test(item.url)));
});
test('sector page points to its dedicated video page without mixing it into service count', () => {
    const page = graph().find(node => node['@type'] === 'WebPage');
    assert.equal(page.subjectOf['@id'], VIDEO_URL + '#video');
    assert.ok(html.includes('href="../pages/video/wassit-registration.html"'));
    assert.ok(html.includes('الشرح المرئي: فتح حساب وإيداع عريضة'));
    assert.doesNotMatch(html, /احتفظ بالرابط للعودة إليه عند نشر/);
});
test('Hero claims describe the three available actions and avoid unsupported response guarantees', () => {
    assert.ok(html.includes('إيداع عريضة'));
    assert.ok(html.includes('متابعة الملف'));
    assert.ok(html.includes('تقديم اقتراح'));
    assert.doesNotMatch(html, /10\/10|استجابة فورية|إمكانية الوصول/);
});
test('Open Graph and Twitter metadata remain consistent', () => {
    assert.equal(meta('og:url'), PAGE_URL);
    assert.equal(meta('og:title'), meta('twitter:title'));
    assert.equal(meta('og:description'), meta('twitter:description'));
    assert.equal(meta('og:image'), meta('twitter:image'));
    assert.equal(meta('og:type'), 'website');
    assert.equal(meta('twitter:card'), 'summary');
});
