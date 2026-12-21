/**
 * Stage 06: real-browser mobile smoke and layout regressions.
 * cd tools && npm install && npx playwright install chromium
 * npm run qa:mobile
 * npm run qa:mobile -- --baseline-url=http://127.0.0.1:8081/dz_portal/
 *
 * BASE_URL can point at a local preview instead of public GitHub Pages.
 * The baseline URL must be a separately hosted/checked-out OLD version.
 * GitHub Actions workflow: .github/workflows/cwv-browser-audit.yml.
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const blockAds = args.includes('--block-ads');
const option = (name) => args.find((x) => x.startsWith(name + '='))?.slice(name.length + 1);
const currentUrl = new URL(option('--url') || process.env.BASE_URL || 'https://imadtbn.github.io/dz_portal/');
const baselineArg = option('--baseline-url') || process.env.BASELINE_URL || '';
const baselineUrl = baselineArg ? new URL(baselineArg) : null;
const output = path.resolve(process.cwd(), 'mobile-qa-output');
const representativePages = [
  ['home', ''],
  ['education', 'sectors/education.html'],
  ['awlyaa', 'sectors/awlyaa-education.html'],
  ['progres', 'sectors/progres.mesrs.html'],
  ['awlyaa-process', 'pages/process/awlyaa-process.html'],
  ['poste', 'sectors/poste.html'],
  ['sntf', 'sectors/sntf.html'],
];
const viewportArg = option('--viewports');
const viewports = viewportArg
  ? viewportArg.split(',').map(Number).filter((n) => Number.isInteger(n) && n >= 280 && n <= 1920)
  : args.includes('--quick') ? [390] : [320, 360, 390, 412];
if (!viewports.length) throw new Error('No valid viewport widths supplied.');
const sitePath = '/dz_portal/';
const pageFromSitemapUrl = (value) => {
  let url;
  try { url = new URL(value, currentUrl); } catch { return null; }
  if ((url.origin !== currentUrl.origin && url.origin !== 'https://imadtbn.github.io') ||
      !url.pathname.startsWith(sitePath)) return null;
  if (!/\.html$/i.test(url.pathname) && url.pathname !== sitePath) return null;
  if (url.search || url.hash) return null;
  const relative = url.pathname.slice(sitePath.length);
  if (relative.startsWith('../') || relative.includes('\\\\')) return null;
  return relative;
};
async function sitemapPages() {
  const sitemapUrl = new URL('sitemap.xml', currentUrl).href;
  const response = await fetch(sitemapUrl);
  if (!response.ok) throw new Error('Cannot load sitemap.xml: HTTP ' + response.status);
  const xml = await response.text();
  const found = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)]
    .map((match) => pageFromSitemapUrl(match[1].trim())).filter((x) => x !== null);
  return [...new Set(found)].map((relative) => [relative || 'home', relative]);
}
const pagesArg = option('--pages');
const pages = pagesArg
  ? pagesArg.split(',').map((value) => value.trim()).filter(Boolean).map((relative) => {
      if (relative.startsWith('/') || relative.split('/').includes('..') || !/\.html$/i.test(relative)) {
        throw new Error('Invalid --pages entry: ' + relative);
      }
      return [relative.replace(/\.html$/i, '').replaceAll('/', '__'), relative];
    })
  : args.includes('--all-sitemap-pages') ? await sitemapPages() : representativePages;
if (!pages.length) throw new Error('No pages selected.');
const toUrl = (base, relative) => new URL(relative, base.pathname.endsWith('/') ? base : new URL(base.href + '/')).href;
const fmt = (n) => Number.isFinite(n) ? Number(n.toFixed(4)) : null;

function layoutShiftScore(shifts) {
  let start = 0, previous = -Infinity, sum = 0, max = 0;
  for (const s of shifts.filter((e) => !e.hadRecentInput).sort((a, b) => a.time - b.time)) {
    if (s.time - previous > 1000 || s.time - start > 5000) {
      start = s.time;
      sum = 0;
    }
    sum += s.value;
    max = Math.max(max, sum);
    previous = s.time;
  }
  return fmt(max);
}

const results = [];
const browser = await chromium.launch({ headless: true });
await mkdir(output, { recursive: true });

async function measure(version, base, name, relative, width) {
  const context = await browser.newContext({
    viewport: { width, height: 800 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ar-DZ',
    serviceWorkers: 'allow',
  });
  const page = await context.newPage();
  const runMode = blockAds ? 'ads-blocked' : 'ads-enabled';
  const dir = path.join(output, version, runMode, name, String(width));
  await mkdir(dir, { recursive: true });
  const res = { version, name, width, blockAds, url: toUrl(base, relative), checks: [], warnings: [], errors: [] };
  const check = (label, success, detail = '') => {
    res.checks.push({ label, passed: Boolean(success), detail });
  };
  page.on('pageerror', (error) => res.errors.push({
    message: String(error).slice(0, 300),
    stack: String(error?.stack || '').split('\n').slice(0, 6).join('\n').slice(0, 1200),
  }));
  if (blockAds) {
    await page.route('**/*', (route) => {
      const requestUrl = route.request().url();
      if (/pagead2\.googlesyndication|googlesyndication|doubleclick\.net|googleads\.g\.doubleclick|fundingchoicesmessages/i.test(requestUrl)) {
        return route.abort();
      }
      return route.continue();
    });
  }
  page.on('requestfailed', (request) => {
    if (request.url().startsWith(new URL(res.url).origin)) {
      res.warnings.push('Local request failed: ' + request.url().slice(0, 200));
    }
  });
  await page.addInitScript(() => {
    window.__qaShiftEntries = [];
    window.__qaLcpMs = null;
    window.__qaEventEntries = [];
    window.__qaResizeEntries = [];
    window.__qaDomChanges = [];
    const geometrySelector = '.ad-container,.ads-container,.dz-footer-ad,.sector-hero,.hero,.hero-visual,.service-guide,.dz-unified-header,.dz-unified-hero,.quick-links,.main-content,footer';
    window.__qaObserverStatus = { layoutShift: 'pending', lcp: 'pending', event: 'pending', resize: 'pending', mutation: 'pending' };
    const observedGeometry = new WeakSet();
    const describeNode = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
      Array.from(el.classList || []).slice(0, 3).map((name) => '.' + name).join('');
    const geometryObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const node = entry.target;
        if (!node || node.nodeType !== 1) continue;
        const rect = node.getBoundingClientRect();
        window.__qaResizeEntries.push({
          time: Math.round(performance.now() * 10) / 10,
          node: describeNode(node),
          width: Math.round(rect.width * 10) / 10,
          height: Math.round(rect.height * 10) / 10,
          top: Math.round(rect.top * 10) / 10,
        });
      }
    });
    const observeGeometry = (root) => {
      if (!root || root.nodeType !== 1 || typeof root.querySelectorAll !== 'function') return;
      const candidates = [];
      if (root.matches?.(geometrySelector)) candidates.push(root);
      candidates.push(...root.querySelectorAll(geometrySelector));
      for (const node of candidates) {
        if (!node || node.nodeType !== 1 || observedGeometry.has(node)) continue;
        observedGeometry.add(node);
        try {
          geometryObserver.observe(node);
          window.__qaObserverStatus.resize = 'observing';
        } catch (error) {
          window.__qaObserverStatus.resize = 'unavailable: ' + String(error);
        }
      }
    };
    const startGeometryObservation = () => {
      const root = document.body;
      if (root?.nodeType === 1) observeGeometry(root);
      else window.__qaObserverStatus.resize = 'unavailable: document.body is not a Node';
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startGeometryObservation, { once: true });
    } else {
      startGeometryObservation();
    }
    const mutationObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) observeGeometry(node);
        if (mutation.addedNodes.length || mutation.removedNodes.length || mutation.type === 'attributes') {
          const target = mutation.target?.nodeType === 1 ? mutation.target : mutation.target?.parentElement;
          const targetName = target ? describeNode(target) : '(unknown)';
          if (/ad|hero|footer|main|body/i.test(targetName)) {
            window.__qaDomChanges.push({
              time: Math.round(performance.now() * 10) / 10,
              target: targetName,
              type: mutation.type,
              attributeName: mutation.attributeName || null,
              added: mutation.addedNodes.length,
              removed: mutation.removedNodes.length,
            });
          }
        }
      }
    });
    const startMutationObservation = () => {
      const root = document.documentElement;
      if (!root || root.nodeType !== 1) {
        window.__qaObserverStatus.mutation = 'unavailable: document.documentElement is not a Node';
        return;
      }
      try {
        mutationObserver.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
        window.__qaObserverStatus.mutation = 'observing';
      } catch (error) {
        window.__qaObserverStatus.mutation = 'unavailable: ' + String(error);
      }
    };
    if (document.documentElement?.nodeType === 1) startMutationObservation();
    else document.addEventListener('DOMContentLoaded', startMutationObservation, { once: true });
    window.__qaObserverStatus.layoutShift = 'pending';
    window.__qaObserverStatus.lcp = 'pending';
    window.__qaObserverStatus.event = 'pending';
    const observeEntries = (key, type, callback, options) => {
      try {
        const observer = new PerformanceObserver((list) => callback(list.getEntries()));
        observer.observe({ type, buffered: true, ...options });
        window.__qaObserverStatus[key] = 'observing';
      } catch (error) {
        window.__qaObserverStatus[key] = 'unavailable: ' + String(error);
      }
    };
    observeEntries('layoutShift', 'layout-shift', (entries) => {
      for (const e of entries) {
        const sources = Array.from(e.sources || []).map((source) => {
          const describe = (node) => {
            if (!node || node.nodeType !== 1) return '(unknown)';
            const tag = node.tagName.toLowerCase();
            const id = node.id ? '#' + node.id : '';
            const classes = Array.from(node.classList || []).slice(0, 3)
              .map((name) => '.' + name).join('');
            return tag + id + classes;
          };
          const rect = (value) => value ? {
            x: Math.round(value.x * 10) / 10,
            y: Math.round(value.y * 10) / 10,
            width: Math.round(value.width * 10) / 10,
            height: Math.round(value.height * 10) / 10,
          } : null;
          return { node: describe(source.node), previousRect: rect(source.previousRect), currentRect: rect(source.currentRect) };
        });
        window.__qaShiftEntries.push({ time: e.startTime, value: e.value, hadRecentInput: e.hadRecentInput, sources });
      }
    });
    observeEntries('lcp', 'largest-contentful-paint', (entries) => {
      for (const e of entries) window.__qaLcpMs = e.startTime;
    });
    observeEntries('event', 'event', (entries) => {
      for (const e of entries) {
        window.__qaEventEntries.push({
          name: e.name, duration: e.duration, startTime: e.startTime,
          interactionId: e.interactionId || 0,
          target: (() => {
            const el = e.target;
            if (!el) return '(unknown)';
            return el.id ? '#' + el.id : el.tagName.toLowerCase() +
              Array.from(el.classList || []).slice(0, 2).map((c) => '.' + c).join('');
          })()
        });
      }
    }, { durationThreshold: 16 });
  });
  try {
    const response = await page.goto(res.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    check('HTML responds successfully', response?.ok(), String(response?.status() || 'no response'));
    await page.screenshot({ path: path.join(dir, 'initial.png'), fullPage: false });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(dir, 'settled.png'), fullPage: false });

    const layout = await page.evaluate(() => {
      const stats = document.querySelector('.sector-hero .hero-stats')
        || document.querySelector('.hero .stats-bar');
      const cards = stats
        ? Array.from(stats.children).filter((el) => getComputedStyle(el).display !== 'none') : [];
      const boxes = cards.map((el) => el.getBoundingClientRect());
      const header = document.querySelector('.header, .site-header, header');
      const hero = document.querySelector('.sector-hero, .hero');
      const br = (node) => {
        if (!node) return null;
        const b = node.getBoundingClientRect();
        return { top: Math.round(b.top), height: Math.round(b.height), width: Math.round(b.width) };
      };
      const ads = Array.from(document.querySelectorAll('ins.adsbygoogle')).map((el) => ({
        slot: el.dataset.adSlot || '(none)',
        format: el.dataset.adFormat || 'auto',
        width: Math.round(el.getBoundingClientRect().width),
        height: Math.round(el.getBoundingClientRect().height),
        status: el.getAttribute('data-adsbygoogle-status') || el.dataset.dzAdRequested || '',
      }));
      return {
        viewport: innerWidth,
        visualViewportWidth: window.visualViewport?.width ?? innerWidth,
        documentClientWidth: document.documentElement.clientWidth,
        screenWidth: screen.width,
        devicePixelRatio,
        viewportMeta: document.querySelector('meta[name="viewport"]')?.content || '',
        scrollWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        overflowElements: Array.from(document.querySelectorAll('body *')).map((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return {
            node: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
              Array.from(el.classList || []).slice(0, 3).map((name) => '.' + name).join(''),
            left: Math.round(rect.left * 10) / 10,
            right: Math.round(rect.right * 10) / 10,
            width: Math.round(rect.width * 10) / 10,
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            position: style.position,
            overflowX: style.overflowX,
          };
        }).filter((item) => item.right > (window.visualViewport?.width ?? innerWidth) + 3 || item.left < -3 ||
          item.scrollWidth > item.clientWidth + 3)
          .sort((a, b) => Math.max(b.right - innerWidth, -b.left, b.scrollWidth - b.clientWidth) -
            Math.max(a.right - innerWidth, -a.left, a.scrollWidth - a.clientWidth)).slice(0, 12),
        title: document.title,
        header: br(header),
        hero: br(hero),
        statsCount: boxes.length,
        statTops: boxes.map((b) => Math.round(b.top)),
        statRights: boxes.map((b) => Math.round(b.right)),
        statLefts: boxes.map((b) => Math.round(b.left)),
        css: Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((e) => e.href),
        scripts: Array.from(document.querySelectorAll('script[src]')).map((e) => e.src),
        ads,
        adController: window.__dzAdsStability ? {
          queued: window.__dzAdsStability.queued,
          lastError: window.__dzAdsStability.lastError,
        } : null,
        cards: document.querySelectorAll('.sector-card').length,
        serviceItems: document.querySelectorAll('.service-item').length,
        images: Array.from(document.images).map((img) => {
          const rect = img.getBoundingClientRect();
          return {
            src: img.currentSrc || img.src,
            complete: img.complete,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            widthAttr: img.getAttribute('width'),
            heightAttr: img.getAttribute('height'),
            renderedWidth: Math.round(rect.width),
            renderedHeight: Math.round(rect.height),
            loading: img.loading || 'eager',
          };
        }),
        fontChecks: document.fonts ? {
          status: document.fonts.status,
          tajawal400: document.fonts.check('400 16px Tajawal'),
          tajawal700: document.fonts.check('700 16px Tajawal'),
        } : null,
        video: br(document.querySelector('.video-watch-player')),
      };
    });
    res.layout = layout;
    check('Mobile visual viewport matches requested width',
      Math.abs(layout.visualViewportWidth - width) <= 3,
      'innerWidth=' + layout.viewport + ', visualViewport=' + layout.visualViewportWidth +
      ', documentClientWidth=' + layout.documentClientWidth + ', screenWidth=' + layout.screenWidth +
      ', dpr=' + layout.devicePixelRatio + ', meta=' + layout.viewportMeta);
    check('No horizontal document overflow',
      layout.scrollWidth <= layout.visualViewportWidth + 3,
      'scrollWidth=' + layout.scrollWidth + ', visualViewport=' + layout.visualViewportWidth +
      '; offenders=' + JSON.stringify(layout.overflowElements.slice(0, 6)));
    const hasPrimaryLayout = Boolean(layout.header || layout.hero ||
      await page.locator('main, .container, .tool-container, article, .content-area').count());
    check('Page has a recognized primary layout', hasPrimaryLayout);
    if (layout.statsCount) {
      check('Hero stat cards remain in one row', layout.statsCount === 3 &&
        Math.max(...layout.statTops) - Math.min(...layout.statTops) <= 2,
        JSON.stringify(layout.statTops));
    }
    if (version === 'current') {
      const html = await page.locator('html').getAttribute('lang');
      check('Arabic document language', html === 'ar', String(html));
      const validStyles = layout.css.every((url, i, arr) => arr.indexOf(url) === i);
      check('No repeated CSS URLs', validStyles);
      if (name === 'home' && width === 390) {
        await page.locator('#globalSearch').fill('التربية');
        const gotResults = await page.locator('#searchResults .search-result-item').first()
          .waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
        check('Global search renders suggestions', gotResults);
        // Wait for the explicit completion marker written after refreshNewServices().
        const newServicesReady = await page.waitForFunction(() =>
          document.documentElement.dataset.newServicesReady === 'true',
        null, { timeout: 10000 }).then(() => true).catch(() => false);
        const newButton = page.locator('.filter-btn[data-filter="new"]');
        const newButtonCount = await newButton.count();
        const activeNewCards = await page.locator('.sector-card[data-new="true"]').count();
        const reportedNewCount = Number(await page.locator('html').getAttribute('data-new-services-count'));
        const newButtonVisible = newButtonCount === 1 ? await newButton.isVisible() : false;
        check('New-services filter control exists', newButtonCount === 1,
          'matching controls=' + newButtonCount);
        check('New-services initialization completion is confirmed', newServicesReady);
        check('New-services count matches initialized cards',
          newServicesReady && Number.isFinite(reportedNewCount) && reportedNewCount === activeNewCards,
          'reported=' + reportedNewCount + ', activeCards=' + activeNewCards);
        if (newButtonVisible) {
          check('Visible new-services filter has active cards', activeNewCards > 0,
            'activeNewCards=' + activeNewCards);
          if (activeNewCards > 0) {
            await newButton.click();
            check('New-services filter responds', (await newButton.getAttribute('aria-pressed')) === 'true');
            await page.locator('.filter-btn[data-filter="all"]').click();
          }
        } else {
          check('Hidden new-services filter has no active cards', newButtonCount === 1 && activeNewCards === 0,
            'activeNewCards=' + activeNewCards);
        }
        const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
        const manifestUrl = new URL(manifestHref || '', res.url);
        const manifestResponse = await page.request.get(manifestUrl.href);
        check('PWA manifest responds', manifestResponse.ok());
        if (manifestResponse.ok()) {
          const manifest = await manifestResponse.json();
          check('PWA start URL remains in scope', manifest.scope === '/dz_portal/' &&
            manifest.start_url?.startsWith(manifest.scope));
          for (const icon of manifest.icons || []) {
            const iconUrl = new URL(icon.src, manifestUrl).href;
            const iconResponse = await page.request.get(iconUrl);
            check('PWA icon ' + icon.sizes + ' reachable', iconResponse.ok());
            if (iconResponse.ok() && /^\d+x\d+$/.test(icon.sizes || '')) {
              const actual = await page.evaluate((url) => new Promise((resolve) => {
                const img = new Image();
                img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
                img.onerror = () => resolve([]);
                img.src = url;
              }), iconUrl);
              const declared = icon.sizes.split('x').map(Number);
              check('PWA icon intrinsic dimensions ' + icon.sizes,
                actual.length === 2 && actual[0] === declared[0] && actual[1] === declared[1],
                'actual=' + actual.join('x'));
            }
          }
        }
        const sw = await page.request.get(new URL('sw.js', base).href);
        check('PWA service worker script reachable', sw.ok());
        const swActive = await page.evaluate(async () => {
          if (!('serviceWorker' in navigator)) return false;
          return Promise.race([
            navigator.serviceWorker.ready.then((registration) => Boolean(registration.active)),
            new Promise((resolve) => setTimeout(() => resolve(false), 9000)),
          ]);
        });
        check('PWA service worker active', swActive);
      }
      if (name === 'education' && width === 390) {
        const quickLink = page.locator('.quick-links .quick-link[href^="#"]').first();
        if (await quickLink.count()) {
          const hash = await quickLink.getAttribute('href');
          const exists = hash && await page.locator(hash).count() > 0;
          check('Quick-link points to an existing section', Boolean(exists), String(hash));
          if (exists) {
            await quickLink.click();
            check('Quick-link updates navigation hash',
              (new URL(page.url()).hash === hash), String(hash));
          }
        }
        const open = page.locator('.search-trigger').first();
        await open.click();
        const dialog = page.locator('.local-search-dialog');
        check('Sector local search opens', await dialog.isVisible());
        const loadedGlobal = await page.evaluate(() => Boolean(
          document.querySelector('script[src*="/searchData.js"]')
        ));
        check('Sector search avoids global index download', !loadedGlobal);
        await page.locator('.local-search-input').press('Escape');
        check('Sector search closes with Escape',
          !(await page.locator('.local-search-dialog').isVisible()));
      }
    }
    for (const ratio of [0.35, 0.7, 1]) {
      await page.evaluate((fraction) => {
        scrollTo(0, Math.round((document.documentElement.scrollHeight - innerHeight) * fraction));
      }, ratio);
      await page.waitForTimeout(550);
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(dir, 'after-scroll.png'), fullPage: false });
    await page.waitForTimeout(500);
    const perf = await page.evaluate(() => ({
      shifts: window.__qaShiftEntries || [],
      events: window.__qaEventEntries || [],
      geometry: window.__qaResizeEntries || [],
      domChanges: window.__qaDomChanges || [],
      resources: performance.getEntriesByType('resource').map((entry) => ({
        name: entry.name,
        initiatorType: entry.initiatorType,
        startTime: Math.round(entry.startTime * 10) / 10,
        duration: Math.round(entry.duration * 10) / 10,
        transferSize: entry.transferSize || 0,
      })).filter((entry) => /font|\.woff2?|adsbygoogle|doubleclick|googleads|\.png|\.jpe?g|\.webp|\.avif/i.test(entry.name)),
      lcp: window.__qaLcpMs,
      fcp: performance.getEntriesByType('paint')
        .find((e) => e.name === 'first-contentful-paint')?.startTime || null,
      observerStatus: window.__qaObserverStatus || {},
      fontStatus: document.fonts?.status || 'unsupported',
    }));
    res.observerStatus = perf.observerStatus || {};
    res.clsStatus = res.observerStatus.layoutShift === 'observing'
      ? (perf.shifts.length ? 'measured' : 'measured-no-shifts')
      : (res.observerStatus.layoutShift || 'unavailable');
    res.lcpStatus = perf.lcp !== null && Number.isFinite(perf.lcp)
      ? 'measured' : (res.observerStatus.lcp === 'observing' ? 'no-entry-before-capture' : (res.observerStatus.lcp || 'unavailable'));
    res.cls = res.observerStatus.layoutShift === 'observing' ? layoutShiftScore(perf.shifts) : null;
    res.layoutShifts = perf.shifts
      .filter((entry) => !entry.hadRecentInput)
      .sort((a, b) => a.time - b.time)
      .map((entry) => ({
        timeMs: fmt(entry.time),
        value: fmt(entry.value),
        sources: entry.sources || [],
      }));
    res.resourceTimeline = perf.resources || [];
    res.geometryTimeline = perf.geometry || [];
    res.domChanges = perf.domChanges || [];
    const eventDurations = perf.events.filter((e) => e.interactionId > 0)
      .sort((a, b) => b.duration - a.duration);
    res.inpLab = {
      longestEventDurationMs: fmt(eventDurations[0]?.duration ?? null),
      topEvents: eventDurations.slice(0, 10).map((e) => ({
        type: e.name, durationMs: fmt(e.duration), startTimeMs: fmt(e.startTime),
        target: e.target, interactionId: e.interactionId
      })),
      note: 'Laboratory Event Timing diagnostics only; not field INP or a substitute for CrUX/Search Console.'
    };
    res.lcpMs = fmt(perf.lcp);
    res.fcpMs = fmt(perf.fcp);
    res.fontStatus = perf.fontStatus;
    for (const [observer, status] of Object.entries(res.observerStatus)) {
      if (status !== 'observing') res.warnings.push(observer + ' observer: ' + status);
    }
    if (res.lcpMs === null) res.warnings.push('LCP unavailable: ' + res.lcpStatus);
    if (res.errors.length) res.warnings.push(res.errors.length + ' uncaught JS errors; triage external scripts separately');
    if (layout.ads.some((slot) => slot.width < 220)) {
      res.warnings.push('One or more AdSense slots are narrower than 220px');
    }
    if (layout.adController?.lastError) {
      res.warnings.push('AdSense controller exception: ' + layout.adController.lastError);
    }
  } catch (error) {
    res.checks.push({ label: 'Page evaluation completed', passed: false, detail: String(error) });
  } finally {
    await writeFile(path.join(dir, 'result.json'), JSON.stringify(res, null, 2), 'utf8');
    results.push(res);
    await context.close();
  }
}
try {
  for (const [name, relative] of pages) {
    for (const width of viewports) {
      if (baselineUrl) await measure('baseline', baselineUrl, name, relative, width);
      await measure('current', currentUrl, name, relative, width);
      console.log('Tested', name, width);
    }
  }
} finally {
  await browser.close();
}

const failures = results.filter((x) => x.checks.some((c) => !c.passed));
const summary = [
  '# DZ Portal — browser-based mobile acceptance test',
  '',
  'Generated: ' + new Date().toISOString(),
  'Target: ' + currentUrl.href,
  'Baseline: ' + (baselineUrl?.href || 'not supplied; no before/after metric claim'),
  '',
  '| Version | Ads mode | Page | Width | CLS lab | CLS status | LCP ms | LCP status | FCP ms | Longest event ms (lab) | Checks |',
  '|---|---|---|---:|---:|---|---:|---|---:|---:|---|',
];
for (const r of results) {
  const failed = r.checks.filter((c) => !c.passed).map((x) => x.label);
  summary.push('| ' + r.version + ' | ' + (r.blockAds ? 'blocked' : 'enabled') + ' | ' + r.name + ' | ' + r.width + ' | ' +
    (r.cls ?? '—') + ' | ' + (r.clsStatus || 'unavailable') + ' | ' + (r.lcpMs ?? '—') + ' | ' +
    (r.lcpStatus || 'unavailable') + ' | ' + (r.fcpMs ?? '—') +
    ' | ' + (r.inpLab?.longestEventDurationMs ?? '—') + ' | ' +
    (failed.length ? 'FAIL: ' + failed.join('; ') : 'PASS') + ' |');
}
summary.push('', 'Failed cases: ' + failures.length + ' of ' + results.length,
  '', 'AdSense no-fill, third-party blocking and font timing may vary; inspect JSON and screenshots.',
  'Laboratory CLS and Event Timing diagnostics are not 28-day CrUX / Search Console field measurements.',
  'Use --all-sitemap-pages for all eligible sitemap HTML pages; --viewports=360,390 controls widths.',
  'To compare a prior revision, supply --baseline-url to an actually served snapshot of that revision.',
  'Use --block-ads to compare layout behavior with Google ad requests blocked (diagnostic only).',
  'Use --pages=path1.html,path2.html to audit a focused list of same-origin site pages.',
  '');
await writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2), 'utf8');
await writeFile(path.join(output, 'summary.md'), summary.join('\n'), 'utf8');
console.log('Report:', path.join(output, 'summary.md'));
if (failures.length) process.exitCode = 1;
