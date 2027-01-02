const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const PAGE_URL = 'https://imadtbn.github.io/dz_portal/sectors/dzds.html';
const html = fs.readFileSync(path.join(ROOT, 'sectors/dzds.html'), 'utf8');

function metadata() {
    const marker = '<script type="application/ld+json">';
    const start = html.indexOf(marker);
    const end = html.indexOf('</script>', start);
    assert.ok(start >= 0 && end > start, 'JSON-LD block must exist');
    return JSON.parse(html.slice(start + marker.length, end));
}

test('DZDS sector page has unique, focused Arabic SEO metadata', () => {
    assert.ok(html.includes('<title>البوابة الوطنية للخدمات الرقمية DZDS في الجزائر | دليل الخدمات</title>'));
    assert.match(html, /<meta name="description" content="[^"]{110,160}">/);
    assert.ok(html.includes('<link rel="canonical" href="' + PAGE_URL + '">'));
    assert.ok(html.includes('<meta name="robots" content="index, follow'));
    assert.equal((html.match(/<meta name="description"/g) || []).length, 1);
    assert.equal((html.match(/<meta name="author"/g) || []).length, 1);
    assert.equal((html.match(/<h1/gi) || []).length, 1);
    assert.ok(html.includes('البوابة الوطنية للخدمات الرقمية DZDS'));
});

test('Open Graph and Twitter metadata are complete and consistent', () => {
    const get = (key) => {
        const match = html.match(new RegExp('<meta (?:property|name)="' + key + '" content="([^"]+)"'));
        return match && match[1];
    };
    assert.equal(get('og:url'), PAGE_URL);
    assert.equal(get('og:title'), get('twitter:title'));
    assert.equal(get('og:description'), get('twitter:description'));
    assert.equal(get('og:image'), get('twitter:image'));
    assert.equal(get('og:type'), 'website');
    assert.equal(get('twitter:card'), 'summary_large_image');
    assert.equal(get('og:image'), 'https://imadtbn.github.io/dz_portal/assets/images/og/og-dzds-2027.webp');
    for (const key of ['og:title', 'og:description', 'og:type', 'og:url', 'og:image', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
        const count = (html.match(new RegExp('<meta (?:property|name)="' + key + '"', 'g')) || []).length;
        assert.equal(count, 1, 'duplicate or missing metadata key: ' + key);
    }
});

test('JSON-LD describes DZDS separately from HCN and has a valid unique ItemList', () => {
    const graph = metadata()['@graph'];
    const page = graph.find((node) => node['@type'] === 'WebPage');
    const itemList = graph.find((node) => node['@type'] === 'ItemList');
    const hcn = graph.find((node) => node['@type'] === 'GovernmentOrganization');
    const dzds = graph.find((node) => node['@type'] === 'WebSite' && node.url.includes('dzds.dz'));
    assert.ok(page && itemList && hcn && dzds);
    assert.equal(page.url, PAGE_URL);
    assert.equal(page.mainEntity['@id'], itemList['@id']);
    assert.equal(itemList.numberOfItems, itemList.itemListElement.length);
    assert.equal(itemList.itemListElement.length, 6);
    const positions = itemList.itemListElement.map((item) => item.position);
    assert.deepEqual(positions, [1, 2, 3, 4, 5, 6]);
    const ids = graph.map((node) => node['@id']).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, 'JSON-LD @id values must be unique');
    assert.notEqual(hcn['@id'], 'https://imadtbn.github.io/dz_portal/sectors/dzds.html#organization');
    assert.ok(dzds.url.startsWith('https://dzds.dz/'));
    const image = page.primaryImageOfPage;
    assert.equal(image.width, 1200);
    assert.equal(image.height, 630);
});

test('DZDS logo dimensions, sitemap metadata and existing analytics/ad units are preserved', () => {
    assert.ok(html.includes('og:image:width" content="1200"'));
    assert.ok(html.includes('og:image:height" content="630"'));
    assert.ok(html.includes('width="1200" height="630"'));
    assert.ok(html.includes('G-4BCWP0498L'));
    assert.ok(html.includes('ca-pub-5656416032906373'));
    for (const slot of ['7867079394', '3143411927', '8546947691', '6528123169']) {
        assert.ok(html.includes('data-ad-slot="' + slot + '"'));
    }
    const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
    const start = sitemap.indexOf('<loc>' + PAGE_URL + '</loc>');
    assert.ok(start >= 0);
    const entryStart = sitemap.lastIndexOf('<url>', start);
    const entryEnd = sitemap.indexOf('</url>', start);
    const sitemapEntry = sitemap.slice(entryStart, entryEnd);
    const lastmod = sitemapEntry.match(/<lastmod>([^<]+)<\/lastmod>/);
    if (lastmod) assert.match(lastmod[1], /^\d{4}-\d{2}-\d{2}$/);
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/sitemap-data.json'), 'utf8'));
    const record = data.records.find((item) => item.path === 'sectors/dzds.html');
    assert.ok(record);
    assert.equal(record.title, 'البوابة الوطنية للخدمات الرقمية DZDS في الجزائر');
    assert.equal(record.sector_name, 'البوابة الوطنية للخدمات الرقمية DZDS');
});
