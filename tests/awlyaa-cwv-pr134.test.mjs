import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const script = await readFile(new URL('../tools/awlyaa-cwv-diagnostic.mjs', import.meta.url), 'utf8');

test('Awlyaa diagnostic captures trusted user input before interpreting hadRecentInput', () => {
  for (const type of ['pointerdown', 'pointerup', 'click', 'touchstart', 'keydown', 'wheel', 'scroll']) {
    assert.match(script, new RegExp(type));
  }
  assert.match(script, /event\.isTrusted/);
  assert.match(script, /unexplainedRecentInput/);
});

test('Awlyaa diagnostic tracks hero children and known shifting controls', () => {
  for (const selector of ['sector-hero > \*', 'quick-links > \*', '#parent', 'favorites-sector-action', 'dz-share-button', 'dz-share-help']) {
    assert.ok(script.includes(selector), 'Missing selector: ' + selector);
  }
  assert.match(script, /previousRect/);
  assert.match(script, /currentRect/);
});

test('Awlyaa diagnostic reports unexplained recent-input exclusions separately from CLS', () => {
  assert.match(script, /unexplainedRecentInputCount/);
  assert.match(script, /shiftCount/);
  assert.match(script, /hadRecentInput/);
});


test('Awlyaa diagnostic initializes the input event collection before listeners run', () => {
  assert.match(script, /mutations:\s*\[\],\s*inputEvents:\s*\[\]/);
});

test('Shared sector CSS reserves the dynamically injected favorites action space', async () => {
  const css = await readFile(new URL('../assets/css/style-sector.css', import.meta.url), 'utf8');
  assert.match(css, /\.sector-hero\s*\{[^}]*margin-block-end:\s*48px/s);
  assert.match(css, /\.sector-hero\s*\+\s*\.favorites-sector-action:has\(>\s*\[data-favorite-toggle\]\)\s*\{[^}]*min-height:\s*48px/s);
  assert.match(css, /margin-block-start:\s*-42\.4px\s*!important/);
});
