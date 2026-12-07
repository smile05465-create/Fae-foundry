import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const app = new URL('../app/', import.meta.url);
const read = (p) => readFileSync(new URL(p, app), 'utf8');

test('manifest is valid and installable', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  assert.ok(m.icons.some((i) => i.sizes === '192x192'));
  assert.ok(m.icons.some((i) => i.sizes === '512x512'));
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, app)), `missing ${i.src}`);
});

test('service worker caches every file it lists', () => {
  const sw = read('sw.js');
  const list = JSON.parse(sw.match(/ASSETS = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  for (const f of list) if (f !== './') assert.ok(existsSync(new URL(f, app)), `sw lists missing ${f}`);
});

test('no secrets or API keys in the frontend', () => {
  for (const f of ['index.html', 'main.js', 'orb.js', 'states.js', 'chat.js', 'sw.js', 'voice.js', 'companion.js']) {
    const src = read(f);
    assert.doesNotMatch(src, /gsk_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}/, `possible key in ${f}`);
  }
});

test('index has viewport meta and reduced-motion control', () => {
  const html = read('index.html');
  assert.match(html, /name="viewport"/);
  assert.match(html, /id="rm"/);
});
