import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { Script } from 'node:vm';
import { fileURLToPath } from 'node:url';

const url = (p) => new URL('../' + p, import.meta.url);
const read = (p) => readFileSync(url(p), 'utf8');
const htmlClassCount = (html, name) =>
  [...html.matchAll(/class=["']([^"']+)["']/g)]
    .filter((m) => m[1].split(/\s+/).includes(name)).length;

test('critical scripts have valid syntax', () => {
  for (const p of [
    'assets/js/main.js', 'assets/js/deferred-homepage.js',
    'assets/js/ads-stability.js', 'assets/js/localSearch.js'
  ]) assert.doesNotThrow(() => new Script(read(p), { filename: p }));
});

test('sector search keeps its own small index, never queues global searchData on search-trigger alone', () => {
  const sector = read('assets/js/sector.js');
  const local = read('assets/js/localSearch.js');
  const deferred = read('assets/js/deferred-homepage.js');
  assert.match(sector, /loadLocalPageSearch\(\)/);
  assert.match(sector, /localSearch\.js/);
  assert.match(local, /triggers\.forEach\(trigger\s*=>\s*trigger\.addEventListener\("click"/);
  assert.match(local, /local-search-dialog/);
  assert.match(deferred, /document\.getElementById\('globalSearch'\)/);
  assert.match(deferred, /document\.getElementById\('searchResults'\)/);
  assert.match(deferred, /if \(searchInput\) \{\s*document\.querySelectorAll\('\.search-trigger, \[data-search-trigger\]'\)/s);
  assert.match(deferred, /loadLocalScript\('js\/searchData\.js'/);
  assert.match(read('index.html'), /id="globalSearch"/);
});

test('home filters and PWA install remain keyboard-operable without changing badge markup', () => {
  const home = read('index.html');
  const app = read('assets/js/main.js');
  assert.match(home, /id="installAppBtn" role="button" tabindex="0"/);
  assert.match(app, /event\.key === 'Enter' \|\| event\.key === ' '/);
  assert.match(app, /installBtn\.click\(\)/);
  assert.match(app, /beforeinstallprompt/);
  assert.match(app, /appinstalled/);
  assert.match(app, /filterBtns\.forEach/);
  assert.match(home, /data-filter="new"/);
});

test('PWA manifest and all advertised icons exist, and SW keeps the installation scope', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.scope, '/dz_portal/');
  assert.ok(manifest.start_url.startsWith(manifest.scope));
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith('/dz_portal/'), icon.src);
    assert.ok(existsSync(url(icon.src.slice('/dz_portal/'.length))), icon.src);
  }
  const sw = read('sw.js');
  assert.match(sw, /addEventListener\("install"/);
  assert.match(sw, /addEventListener\("activate"/);
  assert.match(sw, /addEventListener\('fetch'/);
  assert.match(read('index.html'), /serviceWorker\.register\("sw\.js"\)/);
});

test('PWA PNG icon dimensions agree with manifest declarations', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const seen = new Set();
  for (const icon of manifest.icons) {
    const declared = icon.sizes.match(/^(\d+)x(\d+)$/);
    if (!declared || seen.has(icon.src)) continue;
    seen.add(icon.src);
    const png = readFileSync(url(icon.src.slice('/dz_portal/'.length)));
    assert.equal(png.subarray(1, 4).toString(), 'PNG', icon.src);
    const actual = [png.readUInt32BE(16), png.readUInt32BE(20)];
    assert.deepEqual(actual, [Number(declared[1]), Number(declared[2])],
      `PWA icon dimensions differ: ${icon.src} is ${actual.join('x')}; generate assets via tools/build-pwa-icons.py`);
  }
});

test('AdSense units and original card counts stay intact on priority pages', () => {
  const pages = [
    ['index.html', 13],
    ['sectors/education.html', 8],
    ['sectors/awlyaa-education.html', 8],
    ['sectors/progres.mesrs.html', 5],
    ['pages/process/awlyaa-process.html', 2],
  ];
  for (const [p, expected] of pages) {
    const html = read(p);
    assert.equal(htmlClassCount(html, 'adsbygoogle'), expected, p);
    assert.match(html, /adsbygoogle\.js\?client=ca-pub-5656416032906373/, p);
    assert.match(html, /assets\/js\/ads-stability\.js/, p);
  }
  assert.equal(htmlClassCount(read('index.html'), 'sector-card'), 93);
  assert.equal(htmlClassCount(read('sectors/education.html'), 'service-item'), 30);
  assert.ok(read('assets/js/ads-stability.js').includes('MIN_AVAILABLE_WIDTH'));
});

test('mobile smoke harness includes viewport checks, PWA, ads, search and optional comparison', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /\[320,\s*360,\s*390,\s*412\]/);
  assert.match(script, /--baseline-url/);
  assert.match(script, /No repeated CSS URLs/);
  assert.match(script, /Global search renders suggestions/);
  assert.match(script, /Sector search avoids global index download/);
  assert.match(script, /PWA manifest responds/);
  assert.match(script, /AdSense controller exception/);
  assert.match(script, /Mobile visual viewport matches requested width/);
  assert.match(script, /visualViewportWidth/);
  assert.match(script, /No horizontal document overflow/);
  assert.match(script, /overflowElements/);
  assert.match(script, /offenders=/);
  assert.match(script, /Page has a recognized primary layout/);
  assert.match(script, /Hero stat cards remain in one row/);
});

test('mobile CWV harness supports sitemap-wide page discovery and safe same-origin filtering', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /--all-sitemap-pages/);
  assert.match(script, /sitemapPages\(\)/);
  assert.match(script, /url\.origin !== currentUrl\.origin/);
  assert.match(script, /url\.pathname\.startsWith\(sitePath\)/);
  assert.match(script, /url\.search \|\| url\.hash/);
  assert.match(script, /--viewports/);
});

test('mobile CWV harness captures layout-shift attribution and resource timing', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /e\.sources \|\| \[\]/);
  assert.match(script, /previousRect/);
  assert.match(script, /currentRect/);
  assert.match(script, /layoutShifts/);
  assert.match(script, /resourceTimeline/);
  assert.match(script, /initiatorType/);
});

test('new-services filter waits for an explicit completed initialization marker', () => {
  const app = read('assets/js/main.js');
  const script = read('tools/mobile-regression.mjs');
  assert.match(app, /dataset\.newServicesReady = 'true'/);
  assert.match(app, /dataset\.newServicesCount = String\(newCount\)/);
  assert.match(script, /dataset\.newServicesReady === 'true'/);
  assert.match(script, /reportedNewCount === activeNewCards/);
  assert.match(script, /New-services initialization completion is confirmed/);
  assert.doesNotMatch(script, /hasAttribute\('data-new'\)/);
});

test('AdSense containers keep their reserved geometry when a slot is unfilled', () => {
  const cssFiles = [
    'assets/css/style-sector.css',
    'assets/css/ads-stability.css',
    'assets/css/tools/health/ads.css',
    'assets/css/tools/unified-tool-template.css',
  ];
  for (const path of cssFiles) {
    const css = read(path);
    assert.doesNotMatch(css, /data-ad-status=["']unfilled["'][\s\S]{0,220}display:\s*none/i, path);
    assert.doesNotMatch(css, /data-ad-status=["']unfilled["'][\s\S]{0,220}height:\s*0/i, path);
  }
});

test('footer ad controller does not inject a duplicate slot and starts before window load', () => {
  const ads = read('assets/js/ads-stability.js');
  const deferred = read('assets/js/deferred-homepage.js');
  assert.match(ads, /document\.querySelector\('ins\.adsbygoogle\[data-ad-slot="1760836049"\]'\)/);
  assert.match(deferred, /if \(document\.querySelector\('footer'\)\)\s*\{\s*loadLocalScript\('js\/ads-stability\.js'\);/);
});

test('CWV harness records image geometry and Tajawal font readiness', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /images: Array\.from\(document\.images\)/);
  assert.match(script, /naturalWidth/);
  assert.match(script, /widthAttr/);
  assert.match(script, /fontChecks/);
  assert.match(script, /tajawal400/);
  assert.match(script, /tajawal700/);
});

test('known missing brand images are restored or use an official source', () => {
  assert.ok(existsSync(url('assets/images/saa.jpg')));
  assert.ok(existsSync(url('assets/images/t-onec.jpg')));
  assert.match(read('sectors/bank/ebanking.algerie.natixis.html'),
    /src="\.\.\/\.\.\/assets\/images\/natixis\.jpg" alt="Natixis Algérie"/);
  assert.match(read('sectors/ufc.dz.html'),
    /src="https:\/\/ufc\.dz\/ufclogo\.png" alt="جامعة التكوين المتواصل"/);
});

test('mobile CWV harness captures geometry timing and supports ad-blocked comparison', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /ResizeObserver/);
  assert.match(script, /geometryTimeline/);
  assert.match(script, /domChanges/);
  assert.match(script, /--block-ads/);
  assert.match(script, /--pages/);
  assert.match(script, /requestUrl/);
  assert.match(script, /route\.abort\(\)/);
});

test('CWV browser workflow runs on pull requests and supports full-site ad diagnostics', () => {
  const workflow = read('.github/workflows/cwv-browser-audit.yml');
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /Start local preview/);
  assert.match(workflow, /--url=http:\/\/127\.0\.0\.1:8000\/dz_portal\//);
  assert.match(workflow, /--block-ads/);
  assert.match(workflow, /--all-sitemap-pages/);
});

test('mobile CWV harness captures Event Timing diagnostics without claiming field INP', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /observeEntries\('event',\s*'event'/);
  assert.match(script, /durationThreshold: 16/);
  assert.match(script, /interactionId/);
  assert.match(script, /longestEventDurationMs/);
  assert.match(script, /not field INP/);
  assert.match(script, /results\.json/);
});


test('APA tool grid children cannot force horizontal overflow on narrow screens', () => {
  const css = read('assets/css/tools/pages/apa-generator.css');
  assert.match(css, /\.apa-layout,\.apa-panel,\.apa-fields,\.apa-row\{min-width:0/);
  assert.match(css, /grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /max-width:100%/);
});

test('CWV measurement reports observer availability and preserves separate ad-mode artifacts', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /observerStatus/);
  assert.match(script, /clsStatus/);
  assert.match(script, /lcpStatus/);
  assert.match(script, /ads-blocked|ads-enabled/);
  assert.match(script, /error\?\.stack/);
  assert.match(script, /no-entry-before-capture/);
});

test('CWV workflow audits APA at four mobile widths', () => {
  const workflow = read('.github/workflows/cwv-browser-audit.yml');
  assert.match(workflow, /Run APA generator responsive regression/);
  assert.match(workflow, /--viewports=320,360,390,412/);
  assert.match(workflow, /apa-generator\.html/);
});


test('sector pages stay free of decorative motion while the homepage hero keeps its visual treatment', () => {
  const sector = read('assets/css/style-sector.css');
  const share = read('assets/css/dz-share.css');
  const favorites = read('assets/css/favorites.css');
  const homepageHero = read('assets/css/home-hero-zellige.css');
  assert.doesNotMatch(sector, /animation\s*:|@keyframes/);
  assert.doesNotMatch(share, /dzShareSoftGlow|dzHelpSoftPulse|animation\s*:/);
  assert.doesNotMatch(favorites, /dzFavoritePulse|@keyframes/);
  assert.doesNotMatch(favorites, /animation\s*:(?!\s*none)/);
  assert.match(homepageHero, /animation\s*:/);
});

test('sector CLS diagnostics retain main-content resize and layout-shift attribution', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /geometrySelector[\s\S]*?main-content/);
  assert.match(script, /new ResizeObserver/);
  assert.match(script, /layout-shift/);
  assert.match(script, /previousRect/);
  assert.match(script, /currentRect/);
  assert.match(script, /domChanges/);
});

test('CWV observers attach only to valid document nodes and report mutation and resize status', () => {
  const script = read('tools/mobile-regression.mjs');
  assert.match(script, /const root = document\.documentElement/);
  assert.match(script, /root\.nodeType !== 1/);
  assert.match(script, /mutationObserver\.observe\(root/);
  assert.match(script, /window\.__qaObserverStatus\.mutation = 'observing'/);
  assert.match(script, /attributes: true/);
  assert.match(script, /window\.__qaObserverStatus\.resize = 'observing'/);
});
test('Naftal process page loads each stylesheet URL once', () => {
  const html = read('pages/process/e-mahata.naftal.html');
  const styles = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)]
    .map((match) => match[0].match(/href=["']([^"']+)["']/i)?.[1])
    .filter(Boolean);
  assert.equal(styles.length, new Set(styles).size);
});
