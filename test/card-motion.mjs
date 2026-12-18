// Run `npm run test:cards` with Node 22 after `npx playwright install chromium`.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright';

Object.assign(process.env, {
  STATIC_EXPORT: '1', NODE_ENV: 'test', PREPLY_SYNC: 'false', DATABASE_PATH: ':memory:',
});
const { createApp } = await import('../server/index.js');
const { config } = await import('../server/config.js');
const { openDb } = await import('../server/db.js');
const { sessions } = await import('../server/catalog.js');

// Keep the first three sessions in the homepage's upcoming row after their real dates pass.
// Only the copy of the catalog in this test process is affected.
const shift = Date.now() + 86400000 - Date.parse(sessions[0].startsAt);
if (shift > 0) {
  for (const session of sessions) session.startsAt = new Date(Date.parse(session.startsAt) + shift).toISOString();
}

const browser = await chromium.launch();
const db = openDb(':memory:');
const server = createApp({ db }).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = (config.baseUrl = 'http://127.0.0.1:' + server.address().port);
const webinars = ['1', '2', '3'];
const modules = ['communication-and-conflict', 'self-awareness'];
const all = [...webinars, ...modules];
const errors = [];

async function visit(path, options = {}) {
  const page = await browser.newPage({
    baseURL: origin, colorScheme: 'light', reducedMotion: 'no-preference',
    viewport: { width: 1366, height: 850 }, serviceWorkers: 'block', ...options,
  });
  page.setDefaultTimeout(6500);
  const scripts = [];
  page.on('pageerror', (error) => errors.push(path + ' ' + error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('Could not load cover animation'))
      errors.push(path + ' ' + msg.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  await page.route('**/*', (route) => {
    const request = route.request();
    if (!request.url().startsWith(origin + '/')) return route.abort();
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
    return route.continue();
  });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('.cover-scene').count(), 0, path + ' should start with still art');
  const loadedGSAP = () => scripts.includes('/gsap.js');
  assert.equal(loadedGSAP(), false, path + ' loaded GSAP before any interaction');
  return { page, loadedGSAP };
}

async function prepare(page, id) {
  // The stretched details link receives clicks above the image, so use real viewport coordinates.
  await page.mouse.move(2, 2);
  const art = page.locator(`.art[data-cover-motion="${id}"]`);
  const link = page.locator('.tile, .program').filter({ has: art }).locator('.tile-info, h3 a');
  await art.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  if (await page.locator('html[data-theme="night"]').count()) {
    await page.waitForFunction((id) => {
      const art = document.querySelector(`.art[data-cover-motion="${id}"]`);
      const img = art.querySelector('picture img');
      return img.currentSrc && new URL(img.currentSrc).pathname.replace('-720.webp', '.webp') === '/media/night/' + id + '.webp' && img.naturalWidth;
    }, id);
  }
  await art.evaluate(el => el.querySelector('picture img').decode());
  const box = await art.boundingBox();
  const center = [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
  async function frame() {
    // Tab may scroll the page. Follow the art and exclude the badge, labels and focus outline.
    const { x, y, width, height } = await art.boundingBox();
    const clip = {
      x: Math.ceil(x + 10), y: Math.ceil(y + 55),
      width: Math.floor(width - 20), height: Math.floor(height - 65),
    };
    return page.screenshot({ clip });
  }
  return { art, link, center, frame };
}

async function interact(page, id, keyboard = false) {
  const { art, link, center, frame } = await prepare(page, id);
  const label = page.url() + ' ' + id + (keyboard ? ' focus' : ' hover');
  const resting = await frame();
  if (keyboard) {
    await link.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert(await link.evaluate(el => el.matches(':focus-visible')), label);
    await art.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  } else {
    await page.mouse.move(...center);
  }
  await art.locator('.cover-scene').waitFor({ state: 'visible' });
  const early = await frame();
  await page.waitForTimeout(2200);
  const late = await frame();
  assert(!early.equals(late), label + ' must change across animation frames');
  assert(!resting.equals(late), label + ' left the illustration unchanged');
  if (keyboard) await page.locator('.brand').first().evaluate(el => el.focus({ preventScroll: true }));
  else await page.mouse.move(2, 2);
  await page.waitForTimeout(1450);
  assert(resting.equals(await frame()), label + ' did not restore the original illustration');
}

try {
  for (const [path, ids] of [['/v2', all], ['/', all], ['/webinars', webinars], ['/modules', modules]]) {
    const { page, loadedGSAP } = await visit(path);
    const night = path === '/';
    if (night) {
      await page.locator('.theme-toggle:visible').first().click();
      await page.waitForSelector('html[data-theme="night"]');
    }
    for (const id of ids) await interact(page, id);
    assert(loadedGSAP(), path + ' did not load GSAP on demand');
    if (path === '/modules' || path === '/v2') await interact(page, ids[0], true);
    await page.close();
    console.log(path, night ? 'night' : 'day', ids.length, 'covers passed');
  }

  const reduced = await visit('/v2', { reducedMotion: 'reduce' });
  const still = await prepare(reduced.page, '1');
  const before = await still.frame();
  await reduced.page.mouse.move(...still.center);
  await reduced.page.waitForTimeout(500);
  assert.equal(await still.art.locator('.cover-scene').count(), 0);
  assert(before.equals(await still.frame()), 'Reduced motion should preserve the resting illustration');
  assert.equal(reduced.loadedGSAP(), false);
  await reduced.page.close();

  const touch = await visit('/v2', { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const card = await prepare(touch.page, '1');
  // A short reading pause on a touch device starts the preview without a tap.
  await card.art.locator('.cover-scene').waitFor({ state: 'visible' });
  const destination = await card.link.getAttribute('href');
  await touch.page.touchscreen.tap(...card.center);
  await touch.page.waitForURL(origin + destination);
  assert.deepEqual(errors, []);
  console.log('Keyboard, reversal, reduced motion and single-tap navigation during a touch preview passed.');
} catch (error) {
  if (errors.length) console.error(errors);
  throw error;
} finally {
  await browser.close();
  server.close();
  db.close();
}
