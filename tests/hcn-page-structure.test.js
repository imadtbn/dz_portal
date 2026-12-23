const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'sectors/hcn.html'), 'utf8');
const jsonMatch = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
assert.ok(jsonMatch, 'HCN page must include a JSON-LD block.');
const structured = JSON.parse(jsonMatch[1]);
const graph = structured['@graph'];
const node = (type) => graph.find((item) => item['@type'] === type || (Array.isArray(item['@type']) && item['@type'].includes(type)));
const page = graph.find((item) => Array.isArray(item['@type']) && item['@type'].includes('WebPage'));
const org = node('GovernmentOrganization');
const list = node('ItemList');
const breadcrumb = node('BreadcrumbList');

test('HCN structured data describes the page and its government organization consistently', () => {
    assert.ok(page, 'Expected a WebPage node.');
    assert.ok(org, 'Expected a GovernmentOrganization node.');
    assert.equal(page.about['@id'], org['@id']);
    assert.equal(page.mainEntity['@id'], org['@id']);
    assert.equal(org.alternateName.includes('HCN'), true);
    assert.equal('foundingDate' in org, false, 'Do not publish an unverified founding date.');
    assert.equal(breadcrumb.itemListElement.at(-1).name, 'المحافظة السامية للرقمنة');
    assert.equal(breadcrumb.itemListElement.at(-1).item, 'https://imadtbn.github.io/dz_portal/sectors/hcn.html');
});

test('HCN ItemList count and item types match the actual related resources', () => {
    assert.ok(list, 'Expected an ItemList node.');
    assert.equal(list.numberOfItems, list.itemListElement.length);
    assert.equal(list.numberOfItems, 5);
    const items = list.itemListElement.map((entry) => entry.item);
    assert.equal(items.filter((item) => item['@type'] === 'Service').length, 3);
    assert.equal(items.filter((item) => item['@type'] === 'WebPage').length, 1);
    assert.equal(items.filter((item) => item['@type'] === 'SoftwareApplication').length, 1);
    assert.ok(items.some((item) => item.url === 'https://imadtbn.github.io/dz_portal/sectors/dzds-guide-registration.html'),
        'The current DZDS registration guide must be referenced.');
});

test('HCN document markup and deferred scripts are not duplicated', () => {
    assert.equal((html.match(/<html\b/gi) || []).length, 1);
    assert.equal((html.match(/<body\b/gi) || []).length, 1);
    assert.equal((html.match(/<\/html>/gi) || []).length, 1);
    assert.equal((html.match(/src=["']\.\.\/assets\/js\/sector\.js["']/g) || []).length, 1);
    assert.equal((html.match(/deferred-homepage\.js/g) || []).length, 1);
    assert.equal((html.match(/\(adsbygoogle\s*=\s*window\.adsbygoogle\s*\|\|\s*\[\]\)\.push\(\{\}\)/g) || []).length, 1);
});

test('HCN AdSense units and confirmed 3017 contact remain unchanged', () => {
    const slots = [...html.matchAll(/data-ad-slot=["']([^"']+)["']/g)].map((match) => match[1]);
    assert.deepEqual(slots, ['7867079394', '3143411927', '8546947691', '6528123169']);
    assert.match(html, /href=["']tel:3017["']/);
    assert.match(html, /data-ad-client=["']ca-pub-5656416032906373["']/);
});
