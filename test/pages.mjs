// Test the built files on a case-sensitive project subpath, without an application server or fallback.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import express from 'express';
import { chromium } from 'playwright';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const files = new Set(readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(dist, join(entry.parentPath, entry.name)).replaceAll('\\', '/')));
const documents = [...files].filter((path) => path.endsWith('.html'));
const prefix = '/Elizbar-tvildiani/';
const app = express().enable('case sensitive routing');
app.use(prefix, express.static(dist));
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const base = origin + prefix;
const issues = new Set();

// The host filesystem may accept the wrong case even when the real Pages server won't.
function checkPath(url, source) {
  const path = decodeURIComponent(url.pathname.slice(prefix.length));
  const file = files.has(path) ? path : (path && path.replace(/\/?$/, '/')) + 'index.html';
  if (!url.pathname.startsWith(prefix) || !files.has(file)) issues.add(source + ' → ' + url.pathname);
  return file;
}

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => issues.add(page.url() + ' ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400) issues.add(r.status() + ' ' + r.url()); });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    checkPath(url, page.url());
    return route.continue();
  });

  for (const locale of ['', 'ka/']) {
    await page.goto(base + locale + '?slide=webinar');
    assert.equal(await page.locator('html').getAttribute('lang'), locale ? 'ka' : 'en');
    await page.waitForSelector('.stage-slide:not([inert]) .portal-ready');
    await page.goto(base + locale);
    await page.waitForSelector('.stage-slide:not([inert]) .sculpture-ready');
  }

  // Exercise lazy chunks and night assets under the project subdirectory.
  await page.locator('.theme-toggle').click();
  for (const key of ['1', '2', '3', 'communication-and-conflict', 'self-awareness']) {
    const art = page.locator(`[data-cover-motion="${key}"]`);
    await art.scrollIntoViewIfNeeded();
    await page.waitForFunction(({ key, prefix }) => {
      const img = document.querySelector(`[data-cover-motion="${key}"] img`);
      return img.complete && img.naturalWidth &&
        img.currentSrc.replace('-720.webp', '.webp').endsWith(prefix + 'media/night/' + key + '.webp');
    }, { key, prefix });
    const box = await art.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await art.locator('.cover-scene canvas').waitFor({ state: 'visible' });
  }
  await page.mouse.move(1, 1);
  await page.locator('.theme-toggle').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const more = page.locator('#reviews [data-review-more]').first();
  const full = await more.getAttribute('data-full');
  await more.click();
  await page.waitForSelector('#review-dialog[open]');
  assert((await page.textContent('#review-dialog blockquote')).includes(full));
  await page.keyboard.press('Escape');
  await page.waitForSelector('#review-dialog', { state: 'hidden' });

  await page.setViewportSize({ width: 1366, height: 850 });
  const titles = () => page.locator('.tile-grid h3').allTextContents();
  await page.click('.site-nav a[href*="/webinars"]');
  const first = await titles();
  assert(first.length);
  await page.locator('.pager').getByText('2', { exact: true }).click();
  const second = await titles();
  assert(second.length && !second.some((title) => first.includes(title)));
  await page.locator('.filters a').nth(1).click();
  assert((await titles()).length);
  assert.notDeepEqual(await titles(), second);
  await page.click('.site-nav a[href*="/modules"]');
  await page.locator('.tile-grid a[href*="/modules/"]').first().click();
  const count = await page.locator('.outline li').count();
  assert(count > 1);
  await page.locator('.outline li a[href*="/webinars/"]').first().click();
  const id = new URL(page.url()).pathname.split('/').filter(Boolean).at(-1);
  await page.click('.join-box .btn-primary');
  assert.equal(new URL(page.url()).pathname, prefix + 'checkout/');
  assert.equal(new URL(page.url()).searchParams.get('ids'), id);
  assert.equal(await page.locator('[name=session]:checked').inputValue(), id);
  assert(await page.locator('[data-preview]').isVisible());
  assert.equal(await page.locator('#selection [name=provider], #selection [type=submit]').count(), 0);
  await page.check('.pick-group[open] [data-all]');
  const selected = await page.locator('[name=session]:checked').evaluateAll((items) =>
    items.map((item) => ({ id: item.value, cents: Number(item.dataset.cents) })));
  assert.equal(selected.length, count);
  assert.equal(await page.textContent('[data-count]'), String(count));
  assert.equal(Number((await page.textContent('[data-total]')).slice(1)), selected.reduce((sum, s) => sum + s.cents, 0) / 100);
  await page.click('details.language summary');
  await page.click('details.language a[lang=ka]');
  assert.equal(new URL(page.url()).pathname, prefix + 'ka/checkout/');
  assert.deepEqual(new URL(page.url()).searchParams.get('ids').split(',').sort(), selected.map((s) => s.id).sort());
  assert.equal(await page.locator('[name=session]:checked').count(), count);

  const ids = new Map();
  const anchors = [];
  for (const file of documents) {
    await page.goto(base + file.replace(/index\.html$/, ''));
    const refs = await page.evaluate(async () => {
      const images = [...document.images].filter((img) => img.src && new URL(img.src).origin === location.origin);
      await Promise.all(images.map(async (img) => {
        img.loading = 'eager';
        await img.decode().catch(() => { throw new Error('Image failed to decode ' + img.src); });
      }));
      await document.fonts.ready;
      const links = 'a[href],link[rel=icon],img[src],script[src],link[rel=stylesheet]';
      return {
        language: document.documentElement.lang,
        activeForm: !!document.querySelector('form :enabled'),
        ids: [...document.querySelectorAll('[id]')].map((el) => el.id),
        urls: [...document.querySelectorAll(links)].map((el) => el.href || el.src),
      };
    });
    assert.equal(refs.language, file.startsWith('ka/') ? 'ka' : 'en', file + ' language');
    assert(!refs.activeForm, file + ' has enabled form controls in the static preview');
    ids.set(file, new Set(refs.ids));
    for (const href of refs.urls) {
      const url = new URL(href);
      if (url.origin !== origin) continue;
      const target = checkPath(url, file);
      if (url.hash) anchors.push({ file, target, hash: decodeURIComponent(url.hash.slice(1)) });
    }
  }
  for (const { file, target, hash } of anchors)
    if (!ids.get(target)?.has(hash)) issues.add(file + ' → ' + target + '#' + hash);
  assert.deepEqual([...issues], []);
  console.log(`Verified ${documents.length} HTML files, local links, assets, animations, reviews, catalog and checkout at ${prefix}`);
} finally {
  await browser?.close();
  server.close();
}
