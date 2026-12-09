#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = process.cwd();
const SITEMAP_PATH = path.join(ROOT, 'assets/data/sitemap-data.json');
const OUTPUT_DIR = path.join(ROOT, 'reports', 'open-graph-audit');
const TARGET_TYPES = new Set(['sector', 'service', 'dynamic-service']);
const OG_REQUIRED = ['og:title', 'og:description', 'og:type', 'og:url', 'og:image'];
const OG_RECOMMENDED = ['og:site_name', 'og:locale'];
const TWITTER_REQUIRED = ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'];

function parseAttributes(tag) {
  const attrs = {};
  const source = tag.replace(/^<meta\b/i, '').replace(/\/?\s*>$/, '');
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g;
  let match;
  while ((match = re.exec(source))) attrs[match[1].toLowerCase()] = (match[2] ?? match[3] ?? match[4] ?? '').trim();
  return attrs;
}
function extractMeta(html) {
  const entries = [];
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    const key = (attrs.property || attrs.name || '').toLowerCase();
    if (key.startsWith('og:') || key.startsWith('twitter:')) entries.push({ key, content: attrs.content || '' });
  }
  return entries;
}
function csvCell(value) {
  return '"' + String(value ?? '').replace(/"/g, '""') + '"';
}
function isAbsoluteHttpUrl(value) {
  try { const url = new URL(value); return url.protocol === 'http:' || url.protocol === 'https:'; }
  catch { return false; }
}
async function checkImageUrl(url) {
  if (!isAbsoluteHttpUrl(url)) return { reachable: false, status: '', error: 'invalid URL' };
  try {
    let response = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(12000) });
    if (response.status === 405 || response.status === 403) {
      response = await fetch(url, { method: 'GET', headers: { Range: 'bytes=0-0' }, redirect: 'follow', signal: AbortSignal.timeout(12000) });
    }
    return { reachable: response.ok, status: response.status, error: response.ok ? '' : response.statusText || 'HTTP error' };
  } catch (error) {
    return { reachable: false, status: '', error: error.name === 'TimeoutError' ? 'timeout' : error.message };
  }
}
async function main() {
  if (!fs.existsSync(SITEMAP_PATH)) throw new Error('Missing assets/data/sitemap-data.json');
  const sitemap = JSON.parse(fs.readFileSync(SITEMAP_PATH, 'utf8'));
  const pages = (sitemap.records || []).filter(record => TARGET_TYPES.has(record.content_type) && record.status === 'displayable');
  const rows = [];
  for (const page of pages) {
    const absolutePath = path.resolve(ROOT, page.path);
    const row = {
      path: page.path, title: page.title || '', content_type: page.content_type,
      file_exists: fs.existsSync(absolutePath), og_present: false, og_complete: false,
      og_duplicate_keys: [], og_missing: [], og_empty: [], og_image_valid: false,
      og_url_valid: false, og_image_reachable: false, og_image_http_status: '', og_image_check_error: '',
      canonical: '', og_url: '', canonical_matches_og: '',
      twitter_present: false, twitter_complete: false, twitter_missing: [], twitter_duplicate_keys: [],
      status: 'missing-file', notes: ''
    };
    if (!row.file_exists) {
      row.notes = 'HTML file referenced by sitemap does not exist';
      rows.push(row); continue;
    }
    const html = fs.readFileSync(absolutePath, 'utf8');
    const meta = extractMeta(html);
    const counts = new Map(), values = new Map();
    for (const item of meta) {
      counts.set(item.key, (counts.get(item.key) || 0) + 1);
      if (!values.has(item.key)) values.set(item.key, []);
      values.get(item.key).push(item.content);
    }
    const ogKeys = [...counts.keys()].filter(key => key.startsWith('og:'));
    const twitterKeys = [...counts.keys()].filter(key => key.startsWith('twitter:'));
    row.og_present = ogKeys.length > 0;
    row.twitter_present = twitterKeys.length > 0;
    row.og_missing = OG_REQUIRED.filter(key => !counts.has(key));
    row.og_empty = OG_REQUIRED.filter(key => counts.has(key) && !(values.get(key) || []).some(Boolean));
    row.og_duplicate_keys = ogKeys.filter(key => counts.get(key) > 1);
    row.twitter_missing = TWITTER_REQUIRED.filter(key => !counts.has(key) || !(values.get(key) || []).some(Boolean));
    row.twitter_duplicate_keys = twitterKeys.filter(key => counts.get(key) > 1);
    row.twitter_complete = row.twitter_missing.length === 0 && row.twitter_duplicate_keys.length === 0;
    row.og_url = (values.get('og:url') || [''])[0];
    row.og_image_valid = isAbsoluteHttpUrl((values.get('og:image') || [''])[0]);
    row.og_url_valid = isAbsoluteHttpUrl(row.og_url);
    const canonicalMatch = html.match(/<link\b(?=[^>]*\brel\s*=\s*["'][^"']*canonical[^"']*["'])(?=[^>]*\bhref\s*=\s*["']([^"']+)["'])[^>]*>/i);
    row.canonical = canonicalMatch ? (canonicalMatch[1] || '') : '';
    row.canonical_matches_og = row.canonical && row.og_url ? String(row.canonical.replace(/\/$/, '') === row.og_url.replace(/\/$/, '')) : '';
    row.og_complete = row.og_missing.length === 0 && row.og_empty.length === 0 && row.og_url_valid && row.og_image_valid && row.og_duplicate_keys.length === 0;
    if (!row.og_present) row.status = 'missing-og';
    else if (row.og_duplicate_keys.length) row.status = 'duplicate-og';
    else if (!row.og_complete) row.status = 'incomplete-og';
    else row.status = 'complete-og';
    const notes = [];
    if (row.og_missing.length) notes.push('missing: ' + row.og_missing.join('; '));
    if (row.og_empty.length) notes.push('empty: ' + row.og_empty.join('; '));
    if (!row.og_url_valid && row.og_url) notes.push('og:url is not an absolute HTTP(S) URL');
    if (!row.og_image_valid) notes.push('og:image is missing or is not an absolute HTTP(S) URL');
    if (row.og_duplicate_keys.length) notes.push('duplicate: ' + row.og_duplicate_keys.join('; '));
    if (row.canonical_matches_og === 'false') notes.push('canonical and og:url differ');
    if (row.twitter_missing.length) notes.push('Twitter missing: ' + row.twitter_missing.join('; '));
    if (row.twitter_duplicate_keys.length) notes.push('Twitter duplicate: ' + row.twitter_duplicate_keys.join('; '));
    for (const key of OG_RECOMMENDED) if (!counts.has(key)) notes.push('recommended missing: ' + key);
    row.notes = notes.join(' | ');
    rows.push(row);
  }

  const imageUrls = [...new Set(rows.filter(row => row.file_exists).map(row => row.path).map(pagePath => {
    const html = fs.readFileSync(path.resolve(ROOT, pagePath), 'utf8');
    return (extractMeta(html).find(item => item.key === 'og:image') || {}).content || '';
  }).filter(isAbsoluteHttpUrl))];
  const imageChecks = new Map(await Promise.all(imageUrls.map(async url => [url, await checkImageUrl(url)])));
  for (const row of rows) {
    if (!row.file_exists) continue;
    const html = fs.readFileSync(path.resolve(ROOT, row.path), 'utf8');
    const image = (extractMeta(html).find(item => item.key === 'og:image') || {}).content || '';
    const check = imageChecks.get(image);
    if (check) {
      row.og_image_reachable = check.reachable;
      row.og_image_http_status = check.status;
      row.og_image_check_error = check.error;
      if (!check.reachable) row.notes = [row.notes, 'og:image unreachable: ' + (check.status || check.error)].filter(Boolean).join(' | ');
    }
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const columns = ['path','title','content_type','file_exists','og_present','og_complete','status','og_missing','og_empty','og_duplicate_keys','og_url','og_url_valid','og_image_valid','og_image_reachable','og_image_http_status','og_image_check_error','canonical','canonical_matches_og','twitter_present','twitter_complete','twitter_missing','twitter_duplicate_keys','notes'];
  const csv = [columns.map(csvCell).join(','), ...rows.map(row => columns.map(column => csvCell(Array.isArray(row[column]) ? row[column].join('; ') : row[column])).join(','))].join('\n') + '\n';
  fs.writeFileSync(path.join(OUTPUT_DIR, 'open-graph-audit.csv'), csv);
  const count = predicate => rows.filter(predicate).length;
  const summary = {
    total: rows.length, filesMissing: count(row => !row.file_exists),
    ogPresent: count(row => row.og_present), ogMissing: count(row => !row.og_present),
    ogComplete: count(row => row.og_complete), ogIncompleteOrDuplicate: count(row => row.og_present && !row.og_complete),
    twitterPresent: count(row => row.twitter_present), twitterMissing: count(row => !row.twitter_present),
    twitterComplete: count(row => row.twitter_complete),
    twitterIncompleteOrDuplicate: count(row => row.twitter_present && !row.twitter_complete),
    duplicateTwitterPages: count(row => row.twitter_duplicate_keys.length > 0),
    ogImagesReachable: count(row => row.og_image_reachable),
    ogImagesUnreachable: count(row => row.file_exists && row.og_image_valid && !row.og_image_reachable),
    duplicateOgPages: count(row => row.og_duplicate_keys.length > 0),
    canonicalOgMismatch: count(row => row.canonical_matches_og === 'false'),
    duplicateOgPaths: rows.filter(row => row.og_duplicate_keys.length > 0).map(row => row.path),
    incompleteOgPaths: rows.filter(row => row.og_present && !row.og_complete).map(row => row.path),
    incompleteTwitterPaths: rows.filter(row => row.twitter_present && !row.twitter_complete).map(row => row.path),
    canonicalMismatchPaths: rows.filter(row => row.canonical_matches_og === 'false').map(row => row.path),
    unreachableImagePaths: rows.filter(row => row.file_exists && row.og_image_valid && !row.og_image_reachable).map(row => row.path),
    byType: Object.fromEntries([...TARGET_TYPES].map(type => [type, count(row => row.content_type === type)]))
  };
  const missingTagCounts = Object.fromEntries(OG_REQUIRED.map(key => [key, count(row => row.og_missing.includes(key) || row.og_empty.includes(key))]));
  const problemRows = rows.filter(row => !row.og_complete || !row.twitter_complete || row.canonical_matches_og === 'false' || (row.og_image_valid && !row.og_image_reachable));
  const lines = [
    '# Open Graph audit — DZ Portal', '',
    '- Scope: displayable sector, service and dynamic-service HTML pages listed in assets/data/sitemap-data.json.',
    '- Base URL: https://imadtbn.github.io/dz_portal/',
    '- Generated: ' + new Date().toISOString(), '', '## Summary', '',
    '| Metric | Count |', '|---|---:|',
    '| Pages in scope | ' + summary.total + ' |',
    '| HTML files missing | ' + summary.filesMissing + ' |',
    '| Pages with at least one OG tag | ' + summary.ogPresent + ' |',
    '| Pages with no OG tags | ' + summary.ogMissing + ' |',
    '| Pages with complete, non-duplicated required OG tags | ' + summary.ogComplete + ' |',
    '| Pages with incomplete or duplicate OG tags | ' + summary.ogIncompleteOrDuplicate + ' |',
    '| Pages with Twitter metadata | ' + summary.twitterPresent + ' |',
    '| Pages with no Twitter metadata | ' + summary.twitterMissing + ' |',
    '| Pages with complete, non-duplicated Twitter Cards | ' + summary.twitterComplete + ' |',
    '| Pages with incomplete or duplicate Twitter Cards | ' + summary.twitterIncompleteOrDuplicate + ' |',
    '| Pages with duplicate Twitter keys | ' + summary.duplicateTwitterPages + ' |',
    '| OG image URLs reachable over HTTP | ' + summary.ogImagesReachable + ' |',
    '| OG image URLs unreachable or not verified | ' + summary.ogImagesUnreachable + ' |',
    '| Pages with duplicate OG keys | ' + summary.duplicateOgPages + ' |',
    '| Canonical / og:url mismatches | ' + summary.canonicalOgMismatch + ' |', '',
    '## Pages by content type', '', '| Type | Pages |', '|---|---:|',
    ...Object.entries(summary.byType).map(([type, total]) => '| ' + type + ' | ' + total + ' |'),
    '', '## Missing or empty required OG fields', '', '| Tag | Affected pages |', '|---|---:|',
    ...Object.entries(missingTagCounts).map(([tag, total]) => '| ' + tag + ' | ' + total + ' |'),
    '', '## Pages requiring attention', '', '| Page | OG status | Twitter missing | Notes |', '|---|---|---|---|',
    ...problemRows.map(row => '| ' + row.path + ' | ' + row.status + ' | ' + (row.twitter_missing.join(', ') || '—') + ' | ' + (row.notes || '—').replace(/\|/g, '\\|') + ' |'),
    '', '## Interpretation', '',
    '- complete-og means all five required OG tags exist exactly once with non-empty values, and og:url / og:image are absolute HTTP(S) URLs.',
    '- This is a source-code audit; it does not verify that social platforms can fetch images or render previews.',
    '- Twitter completeness requires card, title, description and image exactly once with non-empty values.',
    '- Image reachability is checked against the public URL using HTTP HEAD (or a minimal ranged GET fallback); this does not guarantee that every social crawler accepts the image.',
    '- Dynamic pages are assessed from their initial HTML; metadata injected later by JavaScript is not treated as crawler-visible metadata.', ''
  ];
  fs.writeFileSync(path.join(OUTPUT_DIR, 'open-graph-audit.md'), lines.join('\n'));
  console.log(JSON.stringify({ ...summary, missingRequiredTags: missingTagCounts, reports: OUTPUT_DIR }, null, 2));
  if (summary.filesMissing > 0) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
