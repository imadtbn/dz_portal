#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TARGETS = ['pages/process', 'pages/video'];

function hasAttr(tag, name) {
    return new RegExp('\\\\b' + name + '\\\\s*=', 'i').test(tag);
}
function attr(tag, name) {
    const match = tag.match(new RegExp('\\\\b' + name + '\\\\s*=\\\\s*([\"\\\'])(.*?)\\\\1', 'i'));
    return match ? match[2].trim() : '';
}
function stripTags(value) {
    return value.replace(/<script[\\s\\S]*?<\\/script>/gi, ' ')
        .replace(/<style[\\s\\S]*?<\\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&[a-z#0-9]+;/gi, ' ')
        .replace(/\\s+/g, ' ').trim();
}
function accessibleName(tag, inner = '') {
    return Boolean(attr(tag, 'aria-label') || attr(tag, 'aria-labelledby') || attr(tag, 'title') ||
        stripTags(inner) || (/<img\\b/i.test(inner) && /\\balt\\s*=\\s*[\"'][^\"']+/i.test(inner)));
}
function analyzeHtml(html, file = '<input>') {
    const findings = [];
    const add = (code, severity, message, count = 1) => findings.push({ file, code, severity, message, count });
    const htmlTag = (html.match(/<html\\b[^>]*>/i) || [''])[0];
    if (!hasAttr(htmlTag, 'lang') || !attr(htmlTag, 'lang')) add('html-lang', 'error', 'Missing or empty document language.');
    const mainCount = (html.match(/<main\\b/gi) || []).length;
    if (mainCount !== 1) add('main-landmark', 'warning', 'Expected exactly one main landmark; found ' + mainCount + '.');
    const h1Count = (html.match(/<h1\\b/gi) || []).length;
    if (h1Count !== 1) add('h1-count', 'warning', 'Expected exactly one primary page heading; found ' + h1Count + '.');
    for (const match of html.matchAll(/<img\\b[^>]*>/gi)) {
        const tag = match[0];
        if (!hasAttr(tag, 'alt')) add('img-alt', 'error', 'Image is missing an alt attribute.');
    }
    for (const match of html.matchAll(/<iframe\\b[^>]*>/gi)) {
        const tag = match[0];
        if (!attr(tag, 'title')) add('iframe-title', 'error', 'Embedded frame is missing a descriptive title.');
    }
    for (const match of html.matchAll(/<button\\b([^>]*)>([\\s\\S]*?)<\\/button>/gi)) {
        if (!accessibleName(match[1], match[2])) add('button-name', 'error', 'Button has no discernible accessible name.');
    }
    for (const match of html.matchAll(/<a\\b([^>]*)>([\\s\\S]*?)<\\/a>/gi)) {
        if (!accessibleName(match[1], match[2])) add('link-name', 'error', 'Link has no discernible accessible name.');
    }
    for (const match of html.matchAll(/<input\\b[^>]*>/gi)) {
        const tag = match[0], type = (attr(tag, 'type') || 'text').toLowerCase();
        if (['hidden','submit','button','reset','image'].includes(type)) continue;
        if (!hasAttr(tag, 'aria-label') && !hasAttr(tag, 'aria-labelledby') && !hasAttr(tag, 'title') && !hasAttr(tag, 'id')) {
            add('input-label', 'warning', 'Input may be missing an associated label.');
        } else if (hasAttr(tag, 'id')) {
            const id = attr(tag, 'id');
            const escaped = id.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');
            if (!new RegExp('<label\\\\b[^>]*\\\\bfor\\\\s*=\\\\s*[\"\\\']' + escaped + '[\"\\\']', 'i').test(html) &&
                !hasAttr(tag, 'aria-label') && !hasAttr(tag, 'aria-labelledby') && !hasAttr(tag, 'title')) {
                add('input-label', 'warning', 'Input #' + id + ' has no detected associated label.');
            }
        }
    }
    return findings;
}
function collectHtml(dir) {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? collectHtml(full) : (entry.isFile() && entry.name.endsWith('.html') ? [full] : []);
    });
}
function runAudit() {
    const files = TARGETS.flatMap(target => collectHtml(path.join(ROOT, target)));
    const findings = files.flatMap(file => analyzeHtml(fs.readFileSync(file, 'utf8'), path.relative(ROOT, file)));
    const summary = {
        scannedFiles: files.length,
        errorFindings: findings.filter(item => item.severity === 'error').reduce((sum, item) => sum + item.count, 0),
        warningFindings: findings.filter(item => item.severity === 'warning').reduce((sum, item) => sum + item.count, 0),
        byRule: Object.fromEntries([...new Set(findings.map(item => item.code))].map(code => [code, findings.filter(item => item.code === code).reduce((sum, item) => sum + item.count, 0)])),
        findings
    };
    const output = path.join(ROOT, 'reports', 'guide-accessibility-audit');
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(summary, null, 2) + '\\n');
    console.log(JSON.stringify({ ...summary, report: 'reports/guide-accessibility-audit/report.json' }, null, 2));
    return summary;
}
if (require.main === module) runAudit();
module.exports = { analyzeHtml, runAudit };
