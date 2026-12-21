import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const baseUrl = process.env.CWV_BASE_URL || 'http://127.0.0.1:8000/dz_portal/';
const widths = [390, 1440];
const modes = ['ads-enabled', 'ads-blocked'];
const output = path.resolve(process.cwd(), 'mobile-qa-output/awlyaa-root-cause');
const browser = await chromium.launch({ headless: true });
await mkdir(output, { recursive: true });
const reports = [];

for (const mode of modes) {
  for (const width of widths) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      deviceScaleFactor: width < 600 ? 2 : 1,
      isMobile: width < 600,
      hasTouch: width < 600,
      locale: 'ar-DZ',
      serviceWorkers: 'allow',
    });
    const page = await context.newPage();
    const report = {
      mode, width, url: new URL('sectors/awlyaa-education.html', baseUrl).href,
      observers: {}, layoutShifts: [], geometry: [], fonts: [], mutations: [], inputEvents: [],
      adEvents: [], longTasks: [], errors: [],
    };
    page.on('pageerror', error => report.errors.push(String(error)));
    if (mode === 'ads-blocked') {
      await page.route('**/*', route => {
        if (/pagead2\.googlesyndication|googlesyndication|doubleclick\.net|googleads\.g\.doubleclick|fundingchoicesmessages/i.test(route.request().url())) {
          return route.abort();
        }
        return route.continue();
      });
    }
    await page.addInitScript(() => {
      const now = () => Math.round(performance.now() * 10) / 10;
      const describe = node => {
        if (!node) return '(missing)';
        if (node.nodeType !== 1) return node.parentElement ? `(${node.nodeName} in ${describe(node.parentElement)})` : `(${node.nodeName})`;
        return node.tagName.toLowerCase() + (node.id ? '#' + node.id : '') +
          [...(node.classList || [])].slice(0, 5).map(name => '.' + name).join('');
      };
      window.__awlyaaCwv = {
        observers: {}, shifts: [], geometry: [], fonts: [], mutations: [], inputEvents: [], ads: [], longTasks: [], lcp: null,
      };
      const state = window.__awlyaaCwv;
      const selectors = '.header,.breadcrumb,.sector-hero,.sector-hero > *, .sector-hero .hero-content,.sector-hero .hero-text,.sector-hero .hero-stats,.quick-links,.quick-links > *,#parent,.favorites-sector-action,.dz-share-button,.dz-share-help,.sidebar,.main-content,.content-area,.exam-banner,.ad-container,ins.adsbygoogle,footer';
      try {
        const ro = new ResizeObserver(entries => entries.forEach(entry => {
          const r = entry.target.getBoundingClientRect();
          state.geometry.push({ time: now(), node: describe(entry.target),
            x: +r.x.toFixed(1), y: +r.y.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) });
        }));
        const seen = new WeakSet();
        const observe = root => {
          if (!root || root.nodeType !== 1) return;
          const nodes = [...(root.matches?.(selectors) ? [root] : []), ...root.querySelectorAll(selectors)];
          nodes.forEach(node => { if (!seen.has(node)) { seen.add(node); ro.observe(node); } });
        };
        const mo = new MutationObserver(records => records.forEach(record => {
          [...record.addedNodes].forEach(observe);
          const target = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
          if (record.type === 'attributes' || /main-content|quick-links|sector-hero|ad-container|adsbygoogle/.test(describe(target))) {
            state.mutations.push({ time: now(), type: record.type, attribute: record.attributeName || null,
              target: describe(target), added: record.addedNodes?.length || 0, removed: record.removedNodes?.length || 0 });
          }
        }));
        const start = () => { observe(document.body); mo.observe(document.documentElement,
          { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
          state.observers.resize = 'observing'; state.observers.mutation = 'observing'; };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
      } catch (error) { state.observers.geometryError = String(error); }
      for (const type of ['pointerdown', 'pointerup', 'click', 'touchstart', 'keydown', 'wheel', 'scroll']) {
        document.addEventListener(type, event => state.inputEvents.push({ time: now(), type,
          trusted: event.isTrusted, target: describe(event.target) }), { capture: true, passive: true });
      }
      try {
        new PerformanceObserver(list => list.getEntries().forEach(entry => state.shifts.push({
          time: entry.startTime, value: entry.value, hadRecentInput: entry.hadRecentInput,
          sources: [...(entry.sources || [])].map(source => ({
            node: describe(source.node), nodeType: source.node?.nodeType ?? null,
            previousRect: source.previousRect ? { x: source.previousRect.x, y: source.previousRect.y,
              width: source.previousRect.width, height: source.previousRect.height } : null,
            currentRect: source.currentRect ? { x: source.currentRect.x, y: source.currentRect.y,
              width: source.currentRect.width, height: source.currentRect.height } : null,
          })),
        }))).observe({ type: 'layout-shift', buffered: true });
        state.observers.layoutShift = 'observing';
      } catch (error) { state.observers.layoutShift = 'unavailable: ' + String(error); }
      try {
        new PerformanceObserver(list => list.getEntries().forEach(entry => state.longTasks.push({
          startTime: entry.startTime, duration: entry.duration,
        }))).observe({ type: 'longtask', buffered: true });
        state.observers.longTask = 'observing';
      } catch (error) { state.observers.longTask = 'unavailable: ' + String(error); }
      try {
        new PerformanceObserver(list => list.getEntries().forEach(entry => {
          state.lcp = { time: entry.startTime, size: entry.size, id: entry.id || '',
            element: describe(entry.element) };
        })).observe({ type: 'largest-contentful-paint', buffered: true });
        state.observers.lcp = 'observing';
      } catch (error) { state.observers.lcp = 'unavailable: ' + String(error); }
      document.addEventListener('DOMContentLoaded', () => {
        document.fonts?.addEventListener('loading', () => state.fonts.push({ time: now(), event: 'loading' }));
        document.fonts?.addEventListener('loadingdone', event => state.fonts.push({
          time: now(), event: 'loadingdone', faces: [...event.fontfaces].map(face => ({
            family: face.family, weight: face.weight, status: face.status,
          })),
        }));
        state.fonts.push({ time: now(), event: 'domcontentloaded', status: document.fonts?.status || 'unsupported' });
      }, { once: true });
    });
    try {
      const response = await page.goto(report.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      report.httpStatus = response?.status() ?? null;
      await page.waitForTimeout(5000);
      report.final = await page.evaluate(async () => {
        const state = window.__awlyaaCwv;
        const fontsReadyAt = performance.now();
        await document.fonts.ready;
        state.fonts.push({ time: Math.round(performance.now() * 10) / 10,
          event: 'fonts-ready', waitedFrom: Math.round(fontsReadyAt * 10) / 10 });
        const shifts = state.shifts.filter(entry => !entry.hadRecentInput);
        let sessionStart = 0, previous = -Infinity, total = 0, cls = 0;
        for (const shift of shifts.sort((a,b) => a.time - b.time)) {
          if (shift.time - previous > 1000 || shift.time - sessionStart > 5000) { sessionStart = shift.time; total = 0; }
          total += shift.value; cls = Math.max(cls, total); previous = shift.time;
        }
        const resources = performance.getEntriesByType('resource').filter(entry =>
          /fonts\.(googleapis|gstatic)|pagead|googlesyndication|doubleclick/i.test(entry.name))
          .map(entry => ({ name: entry.name, startTime: entry.startTime, responseEnd: entry.responseEnd,
            duration: entry.duration, initiatorType: entry.initiatorType }));
        const ads = [...document.querySelectorAll('ins.adsbygoogle')].map(el => {
          const rect = el.getBoundingClientRect();
          return { slot: el.dataset.adSlot || null, status: el.dataset.adsbygoogleStatus ||
            el.getAttribute('data-adsbygoogle-status'), width: rect.width, height: rect.height,
            top: rect.top, parent: el.parentElement?.className || '' };
        });
        const unexplainedRecentInput = state.shifts.filter(entry => entry.hadRecentInput &&
          !state.inputEvents.some(input => input.trusted && input.time <= entry.time && entry.time - input.time <= 500));
        return { observers: state.observers, cls, shiftCount: shifts.length, layoutShifts: state.shifts, lcp: state.lcp,
          geometry: state.geometry, fonts: state.fonts, mutations: state.mutations, inputEvents: state.inputEvents,
          unexplainedRecentInput: unexplainedRecentInput.map(entry => ({ time: entry.time, value: entry.value })), longTasks: state.longTasks,
          ads, resources, documentWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth,
          mainContent: (() => { const el = document.querySelector('.main-content'); if (!el) return null;
            const r = el.getBoundingClientRect(); return { top: r.top, height: r.height, width: r.width }; })(),
          quickLinks: (() => { const el = document.querySelector('.quick-links'); if (!el) return null;
            const r = el.getBoundingClientRect(); return { top: r.top, height: r.height, width: r.width }; })(),
          scripts: [...document.scripts].filter(s => s.src).map(s => s.src),
        };
      });
      report.errors = [...report.errors, ...(await page.evaluate(() => window.__awlyaaCwv?.errors || []))];
    } catch (error) { report.errors.push(String(error)); }
    reports.push(report);
    await writeFile(path.join(output, `${mode}-${width}.json`), JSON.stringify(report, null, 2));
    await context.close();
  }
}
await browser.close();
await writeFile(path.join(output, 'summary.json'), JSON.stringify(reports.map(r => ({
  mode: r.mode, width: r.width, httpStatus: r.httpStatus, cls: r.final?.cls ?? null,
  shiftCount: r.final?.shiftCount ?? null, unexplainedRecentInputCount: r.final?.unexplainedRecentInput?.length ?? null,
  observers: r.final?.observers ?? {},
  lcpMs: r.final?.lcp?.time ?? null, tbtApproxMs: (r.final?.longTasks || []).reduce((sum, task) => sum + Math.max(0, task.duration - 50), 0), longTaskCount: r.final?.longTasks?.length ?? null, longestLongTaskMs: Math.max(0, ...(r.final?.longTasks || []).map(x => x.duration)),
  errors: r.errors,
})), null, 2));
console.log(JSON.stringify(reports.map(r => ({
  mode: r.mode, width: r.width, httpStatus: r.httpStatus, cls: r.final?.cls ?? null,
  shiftCount: r.final?.shiftCount ?? null, observers: r.final?.observers ?? {}, errors: r.errors,
})), null, 2));
