// Walks the back office in a real browser. Set SCREENS=folder to keep a picture of every screen.
import { chromium } from 'playwright';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'elizbar-admin-browser-'));
Object.assign(process.env, {
  NODE_ENV: 'test', STATIC_EXPORT: '1', PREPLY_SYNC: 'false', DATABASE_PATH: join(dir, 'site.sqlite'),
  ADMIN_EMAILS: 'elizbar@example.org', BREVO_API_KEY: '', USDT_BEP20_ADDRESS: '0x962c965757cdc061a215a658fa54a6054f069324',
});
const { createApp } = await import('../server/index.js');
const { config } = await import('../server/config.js');
const { openDb } = await import('../server/db.js');
const { hashPassword } = await import('../server/auth.js');

const db = openDb();
const server = createApp({ db }).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = (config.baseUrl = 'http://127.0.0.1:' + server.address().port);
const screens = process.env.SCREENS;
if (screens) mkdirSync(screens, { recursive: true });

const password = randomBytes(12).toString('base64url');
const cookies = {};
for (const [email, name] of [['elizbar@example.org', 'Elizbar Tvildiani'], ['sample.customer@example.org', 'Sample Customer']]) {
  const id = db.prepare("INSERT INTO users(email,name,password_hash,email_verified_at) VALUES (?,?,?,'2026-12-01')").run(email, name, await hashPassword(password)).lastInsertRowid;
  const sid = randomBytes(32).toString('base64url');
  db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,'2099-01-01')").run(createHash('sha256').update(sid).digest('hex'), id);
  cookies[name] = sid;
}
const browser = await chromium.launch();
const errors = [];
async function open(who, options = {}) {
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...options });
  if (who) await context.addCookies([{ name: 'sid', value: cookies[who], url: origin }]);
  await context.route('**/*', (route) => (/^(data|blob):/.test(route.request().url()) || route.request().url().startsWith(origin) ? route.continue() : route.abort()));
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(page.url() + ' ' + error.message));
  page.on('console', (message) => { if (message.type() === 'error' && !/ERR_FAILED/.test(message.text())) errors.push(page.url() + ' ' + message.text()); });
  return page;
}
const saved = (page) => page.locator('.flag').filter({ hasText: /Saved|შენახულია/ }).waitFor();

try {
  // A purchase to look at.
  const customer = await open('Sample Customer');
  await customer.goto('/checkout?ids=psychology-of-decisions');
  await customer.click('#selection [type=submit]');
  await customer.waitForSelector('[data-address]:visible');
  await customer.fill('#transaction [name=hash]', '0x' + 'ab'.repeat(32));
  await customer.click('#transaction [type=submit]');
  await customer.waitForSelector('[data-state]:has-text("Transfer in review")');

  const admin = await open('Elizbar Tvildiani');
  await admin.goto('/admin');
  assert.equal(await admin.locator('html').getAttribute('lang'), 'en');
  const order = '/admin/orders/' + db.prepare('SELECT id FROM orders').get().id;
  const pages = ['', '/orders', order.slice(6), '/customers', '/customers/2', '/webinars', '/webinars/difficult-conversations', '/webinars/new', '/modules', '/modules/self-awareness',
    '/events', '/texts/home', '/texts/about', '/texts?q=Elizbar', '/media', '/forms/checkout', '/forms/signup', '/forms/signin', '/emails', '/emails/receipt', '/emails/frame', '/settings'];

  // Every screen fits a computer and a phone in both languages.
  for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const view = await open('Elizbar Tvildiani', { viewport });
    for (const lang of ['en', 'ka'])
      for (const path of pages) {
        await view.goto('/admin' + path + (path.includes('?') ? '&' : '?') + 'lang=' + lang);
        const wide = await view.evaluate(() => {
          if (document.documentElement.scrollWidth <= innerWidth + 1) return '';
          return [...document.querySelectorAll('main *')].filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('.table-wrap, .tabs, .place-nav, .preview')).map((el) => el.className || el.tagName).slice(0, 5).join(', ') || 'page';
        });
        assert.equal(wide, '', `${path} is too wide on ${device} in ${lang}: ${wide}`);
        const cut = await view.evaluate(() => [...document.querySelectorAll('.button, .lozenge, .side-nav a')].filter((el) => el.offsetParent && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent.trim()).slice(0, 3));
        assert.deepEqual(cut, [], `Cut off on ${path}, ${device}, ${lang}`);
        if (screens) {
          await view.waitForTimeout(path.startsWith('/texts/') || path.startsWith('/forms') ? 900 : 250);
          await view.screenshot({ path: join(screens, `${device}-${lang}-${(path || '/overview').slice(1).replace(/ord_[\w-]+/, 'order').replace(/\W+/g, '-')}.png`) });
        }
      }
    await view.context().close();
  }

  // Texts: click a sentence in the preview, change it, see it on the site.
  await admin.goto('/admin/texts/about?lang=en');
  const frame = admin.frameLocator('.preview iframe');
  await frame.locator('h1').click();
  const box = admin.locator('[data-text=en]:focus');
  assert.equal(await box.inputValue(), 'I’m Elizbar.');
  await box.fill('Hello, I’m Elizbar.');
  assert.equal(await frame.locator('h1').textContent(), 'Hello, I’m Elizbar.', 'The preview follows the typing');
  await admin.click('.save-bar [type=submit]');
  await saved(admin);
  await customer.goto('/about?lang=en');
  assert.equal(await customer.textContent('.about h1'), 'Hello, I’m Elizbar.');
  await frame.locator('a[href^="/webinars"]').first().click({ force: true });
  assert.match(admin.url(), /\/admin\/texts\/about/, 'Links in the preview do nothing');

  // Forms: drag, use the keyboard, add a question, and find it at checkout.
  await admin.goto('/admin/forms/checkout');
  const names = () => admin.locator('.field-name').allTextContents();
  const before = await names();
  await admin.locator('.field-item').nth(3).locator('.grip').dragTo(admin.locator('.field-item').first(), { targetPosition: { x: 40, y: 4 } });
  assert.deepEqual(await names(), [before[3], ...before.slice(0, 3), ...before.slice(4)]);
  await admin.locator('.field-item').first().getByRole('button', { name: /Move down/ }).press('Enter');
  assert.deepEqual((await names()).slice(0, 2), [before[0], before[3]]);
  await admin.click('[data-add-field]');
  await admin.locator('.field-details .textfield').nth(0).fill('How did you hear about me?');
  await admin.locator('.field-details .textfield').nth(1).fill('საიდან გაიგეთ ჩემ შესახებ?');
  await admin.click('.save-bar [type=submit]');
  await saved(admin);
  await customer.goto('/checkout?ids=art-of-listening&lang=ka');
  assert(await customer.getByLabel('საიდან გაიგეთ ჩემ შესახებ?').isVisible());

  // Pictures: upload one for English only, and Georgian follows.
  await admin.goto('/admin/media');
  const chooser = admin.waitForEvent('filechooser');
  await admin.locator('#portrait [data-side=en] [data-upload]').click();
  await (await chooser).setFiles('public/media/2.webp');
  await admin.locator('#portrait [data-side=en].own').waitFor();
  assert.match(await admin.locator('#portrait [data-side=ka] img').getAttribute('src'), /^\/uploads\//);
  await admin.click('.save-bar [type=submit]');
  await saved(admin);
  await customer.goto('/about?lang=ka');
  assert(await customer.locator('.film img').evaluate((img) => img.src.includes('/uploads/') && img.decode().then(() => img.naturalWidth > 100)));

  // Emails: the preview follows and a missing link is explained.
  await admin.goto('/admin/emails/verify');
  await admin.locator('[data-email-subject]').filter({ hasText: 'Confirm your email' }).waitFor();
  await admin.fill('[name="body.en"]', 'Hello {name}');
  await admin.locator('.error:visible').filter({ hasText: '{link}' }).waitFor();
  admin.on('dialog', (dialog) => dialog.accept());

  // Dark colours are remembered.
  await admin.goto('/admin');
  const theme = await admin.locator('html').getAttribute('data-theme');
  await admin.click('[data-theme-toggle]');
  await admin.reload();
  assert.notEqual(await admin.locator('html').getAttribute('data-theme'), theme);
  if (screens) await admin.screenshot({ path: join(screens, 'desktop-en-overview-dark.png') });

  // Customers change their own password.
  await customer.goto('/account/profile?lang=en');
  if (screens) await customer.screenshot({ path: join(screens, 'site-en-profile.png'), fullPage: true });
  await customer.fill('#dash-password [name=current]', password);
  await customer.fill('#dash-password [name=password]', password + '-new');
  await customer.fill('#dash-password [name=confirm]', password + '-new');
  await customer.click('#dash-password [type=submit]');
  await customer.getByText('Password changed.').waitFor();
  if (screens)
    for (const lang of ['en', 'ka']) {
      const guest = await open(null);
      await guest.goto('/signup?lang=' + lang);
      await guest.screenshot({ path: join(screens, `site-${lang}-signup.png`), fullPage: true });
      await customer.goto('/checkout?ids=art-of-listening&lang=' + lang);
      await customer.screenshot({ path: join(screens, `site-${lang}-checkout.png`), fullPage: true });
      await guest.context().close();
    }
  assert.deepEqual(errors, []);
  console.log('Back office screens, editing, preview, forms, pictures, emails and passwords passed.');
} finally {
  await browser.close();
  server.close();
  server.closeAllConnections();
  db.close();
  rmSync(dir, { recursive: true, force: true });
}
