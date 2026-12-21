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
