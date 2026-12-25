// Run with npm run test:browser after npx playwright install chromium.
import { chromium } from 'playwright';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import preplyReviews from '../server/preply-reviews.json' with { type: 'json' };

Object.assign(process.env, {
  NODE_ENV: 'test',
  REQUIRE_EMAIL_VERIFICATION: 'true',
  ADMIN_EMAILS: 'reviewer@example.org,events@example.org',
  USDT_BEP20_ADDRESS: '0x962c965757cdc061a215a658fa54a6054f069324',
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  BREVO_API_KEY: '',
  PAYPAL_CLIENT_ID: '',
  STRIPE_SECRET_KEY: '',
  MEETING_URL_DIFFICULT_CONVERSATIONS: 'https://example.org/private-session',
  TELEGRAM_URL_COMMUNICATION_AND_CONFLICT: 'https://t.me/test-private-group',
  MATERIALS_URL_DIFFICULT_CONVERSATIONS: 'https://drive.google.com/test-private-drive',
});
const { createApp } = await import('../server/index.js');
const { config } = await import('../server/config.js');
const { openDb } = await import('../server/db.js');
const { devOutbox } = await import('../server/email.js');
const browser = await chromium.launch();
const db = openDb(':memory:');
const server = createApp({ db }).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = (config.baseUrl = 'http://127.0.0.1:' + server.address().port);
const errors = [];
async function page({ hasTouch = false } = {}) {
  const p = await browser.newPage({ baseURL: origin, hasTouch, viewport: { width: 1366, height: 850 } });
  p.setDefaultTimeout(6500);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 500) errors.push(r.url() + ' ' + r.status());
  });
  await p.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(origin + '/')
      ? r.continue()
      : r.abort()
  );
  return p;
}

function mail(email, path) {
  const msg = devOutbox.findLast((m) => m.to === email && m.text.includes(path + '?'));
  assert(msg, 'Missing email for ' + path);
  return msg.text.split('\n').find((s) => s.includes(path + '?'));
}

async function signup(p, email) {
  await p.fill('#name', 'Test User');
  await p.fill('#email', email);
  await p.fill('#password', 'demo password');
  await p.click('#auth-form [type=submit]');
  await p.waitForSelector('.auth-result:visible');
  await p.goto(mail(email, '/api/auth/verify'));
}

// This runs in the browser as part of the existing bilingual viewport sweep.
function pageLayoutIssue() {
  if (document.documentElement.scrollWidth > innerWidth + 1) return 'Page overflows';
  const footer = document.querySelector('footer.site-foot');
  if (!footer || footer.scrollWidth > footer.clientWidth + 1) return 'Footer missing or overflowing';
  for (const path of ['/terms', '/privacy']) {
    if (!footer.querySelector(`.foot-sub a[href="${path}"]`)) return 'Missing footer link ' + path;
  }
  if (!footer.querySelector('a[href="#top"]') || !document.getElementById('top')) return 'Missing back to top';
  const social = [...footer.querySelectorAll('.foot-social a')];
  if (social.length !== 5) return 'Expected five social links';
  for (const name of ['Preply', 'YouTube', 'LinkedIn', 'TikTok', 'Instagram']) {
    const link = social.find((a) => (a.getAttribute('aria-label') || a.textContent).trim() === name);
    if (!link || link.protocol !== 'https:' || !('.' + link.hostname).endsWith('.' + name.toLowerCase() + '.com') ||
        link.target !== '_blank' || !link.relList.contains('noopener')) return 'Invalid social link ' + name;
  }
  const bounds = footer.getBoundingClientRect();
  const boxes = [];
  for (const element of footer.querySelectorAll('a, .foot-sub > span')) {
    const box = element.getBoundingClientRect();
    if (!element.checkVisibility() || !box.width || !box.height || box.left < bounds.left - 1 ||
        box.right > bounds.right + 1 || box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1)
      return 'Footer item outside bounds: ' + element.textContent;
    if (boxes.some((b) => b.left < box.right && b.right > box.left && b.top < box.bottom && b.bottom > box.top))
      return 'Footer overlap at ' + (element.getAttribute('href') || element.textContent);
    boxes.push(box);
  }
}

function newsletterLayout(section) {
  const bounds = section.getBoundingClientRect();
  const image = section.querySelector('img.letter-art').getBoundingClientRect();
  if (section.scrollWidth > section.clientWidth + 1) return 'Newsletter overflows';
  for (const selector of ['img.letter-art', 'h2', 'p', 'form[data-news]', 'input[type=email]', 'button']) {
    const part = section.querySelector(selector);
    if (!part?.checkVisibility()) return `Newsletter ${selector} is hidden or missing`;
    const box = part.getBoundingClientRect();
    if (
      !box.width || !box.height || box.left < bounds.left - 1 || box.right > bounds.right + 1 ||
      box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1
    ) return `Newsletter ${selector} falls outside the section`;
    if (
      !part.matches('.letter-art') && image.left < box.right && image.right > box.left &&
      image.top < box.bottom && image.bottom > box.top
    ) return `Newsletter artwork overlaps ${selector}`;
  }
  return null;
}

async function headerMenus(guest, member) {
  const nav = guest.locator('#main-nav');
  const toggle = guest.locator('.mobile-toggle');
  async function closed(p) {
    assert(await p.locator('#main-nav').isHidden());
    assert.equal(await p.locator('.mobile-toggle:visible').getAttribute('aria-expanded'), 'false');
    assert(await p.locator('.site-head .brand').isVisible());
    const themed = await p.locator('html[data-theme]').count();
    assert.equal(await p.locator('.theme-toggle:visible').count(), themed);
    assert.equal(await p.locator('.site-head :is(a, button, summary):visible').count(), 2 + themed, 'Brand, menu and optional theme');
  }
  await member.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/', '/v2']) {
    for (const lang of ['en', 'ka']) {
      await guest.goto(path + '?source=events&lang=' + lang);
      assert.equal(await guest.getAttribute('html', 'lang'), lang);
      for (const width of [981, 980, 390]) {
        await guest.setViewportSize({ width, height: 844 });
        if (width === 981) {
          assert(await toggle.isHidden());
          assert(await guest.locator('.site-head .language summary').isVisible());
        } else {
          await closed(guest);
          await toggle.click();
          assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
          assert.equal(await nav.locator('a[lang][aria-current]:visible').getAttribute('lang'), lang);
          for (const locale of ['en', 'ka']) {
            const link = nav.locator(`a[lang="${locale}"]:visible`);
            const url = new URL(await link.getAttribute('href'), origin);
            assert.deepEqual([url.pathname, url.searchParams.get('lang'), url.searchParams.get('source')], [path, locale, 'events']);
          }
        }
        for (const href of ['/', '/webinars', '/modules', '/about', '#reviews', '/signin', '/signup'])
          assert(await nav.locator(`a[href="${href}"]`).isVisible(), `Missing ${href} at ${width}px in ${lang}`);
        if (width === 981) continue;
        if (width === 980) await guest.mouse.click(2, 840);
        else {
          await nav.locator('.nav-login').focus();
          await guest.keyboard.press('Escape');
          assert(await toggle.evaluate((el) => el === document.activeElement), 'Escape returns focus to menu');
        }
        await closed(guest);
      }
    }
    // No query string, so following #reviews cannot rely on a reload to close the menu.
    await guest.goto(path);
    const started = await guest.evaluate(() => performance.timeOrigin);
    await toggle.click();
    await nav.locator('a[href$="#reviews"]').click();
    await guest.waitForURL(origin + path + '#reviews');
    assert.equal(await guest.evaluate(() => performance.timeOrigin), started);
    await closed(guest);

    await member.goto(path);
    await closed(member);
    await member.locator('.mobile-toggle').click();
    const account = member.locator('#main-nav');
    assert.equal(await account.locator('.nav-login, .nav-signup').count(), 0);
    assert(await account.locator('a[href="/account"]').isHidden());
    await account.locator('.user-toggle').click();
    for (const selector of ['a[href="/account"]', 'a[href="/account/history"]', 'a[href="/account/profile"]', '[data-signout]'])
      assert(await account.locator(selector).isVisible(), 'Missing mobile account action ' + selector);
  }

  // Language and authentication actions must stay reachable in a short landscape viewport.
  await guest.setViewportSize({ width: 740, height: 320 });
  await guest.goto('/v2?lang=en');
  await toggle.click();
  await nav.locator('a[lang="ka"]:visible').click();
  await guest.waitForURL(origin + '/v2?lang=ka');
  assert.equal(await guest.getAttribute('html', 'lang'), 'ka');
  await closed(guest);
  for (const path of ['/signin', '/signup']) {
    await toggle.click();
    await nav.locator('a[href="' + path + '"]').click();
    await guest.waitForURL(origin + path);
    await closed(guest);
  }
  console.log('Desktop and compact menus passed for guests and members.');
}

async function eventCards() {
  const visitor = await page();
  const mobile = await page({ hasTouch: true });
  const admin = await page();
  const webinar = 'difficult-conversations';
  const standalone = 'psychology-of-decisions';
  const series = 'communication-and-conflict';
  const card = (id, p = visitor) => p.locator(`article:has(a[href="/webinars/${id}"], a[href="/modules/${id}"])`);
  const highlight = (id, p) => card(id, p).locator('.art .event-highlight');
  const picker = (id) => admin.locator(`[data-event="${id}"] select[name=highlight]`);
  const labels = {
    en: ['Upcoming events', 'Webinar series · 1 of 5', 'Standalone', 'Popular', 'People’s Choice'],
    ka: ['მომავალი ღონისძიებები', 'ვებინარების სერია · 1/5', 'ცალკეული', 'პოპულარული', 'ხალხის რჩეული'],
  };

  async function checkMark(id, name, via = 'focus') {
    const p = via === 'tap' ? mobile : visitor;
    const url = p.url();
    const mark = highlight(id, p);
    assert(await mark.evaluate((el) => el.matches('button[data-icon=flame]')));
    assert.equal(await mark.getAttribute('aria-label'), name);
    assert.equal(await mark.innerText(), '', 'Only a vector icon is visible at rest');
    const glyph = mark.locator('svg');
    assert(await glyph.isVisible());
    assert.deepEqual(await mark.evaluate((el) => {
      const button = el.getBoundingClientRect();
      const flame = el.querySelector('svg').getBoundingClientRect();
      const hit = getComputedStyle(el, '::after');
      return [flame.width, flame.height, button.width, button.height, hit.width, hit.height];
    }), [12, 12, 22, 22, '44px', '44px']);
    assert.equal(await glyph.evaluate((el) => getComputedStyle(el).color), 'rgb(198, 83, 38)');
    const tip = p.locator(`[role=tooltip][id="${await mark.getAttribute('aria-describedby')}"]`);
    assert.equal(await mark.getAttribute('aria-expanded'), 'false');
    assert(await tip.isHidden());

    const edge = { position: { x: 31, y: 11 } }; // Inside the hit area, 9px outside the visible circle.
    if (via === 'tap') await mark.tap(edge);
    else if (via === 'hover') await mark.hover(edge);
    else {
      await card(id).locator('.tile-info, h3 a').press('Shift+Tab');
      assert(await mark.evaluate((el) => el.matches(':focus-visible')), 'Badge is in the keyboard tab order');
    }
    await tip.waitFor({ state: 'visible' });
    if (via === 'hover') await tip.hover();
    assert.equal(await mark.getAttribute('aria-expanded'), 'true');
    assert.equal(await glyph.evaluate((el) => getComputedStyle(el).color), 'rgb(198, 83, 38)');
    const text = (await tip.innerText()).trim();
    assert(text.startsWith(name), 'Missing tooltip title: ' + text);
    assert.match(text.slice(name.length), /[ა-ჰ]/.test(name) ? /[ა-ჰ]+ .*[ა-ჰ]/ : /[a-z]+ .*[a-z]/i, 'Expected a localized explanation');
    assert(await tip.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const art = el.closest('.art').getBoundingClientRect();
      const tile = el.closest('article').getBoundingClientRect();
      return box.left >= art.left - 1 && box.right <= art.right + 1 &&
        box.top >= tile.top - 1 && box.bottom <= tile.bottom + 1 &&
        el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1;
    }), `Clipped tooltip for ${id} at ${p.viewportSize().width}px on ${url}`);

    if (via === 'tap') await mark.tap(edge);
    else if (via === 'hover') await p.mouse.move(1, 1);
    else await p.keyboard.press(id === webinar ? 'Escape' : 'Tab');
    await tip.waitFor({ state: 'hidden' });
    assert.equal(await mark.getAttribute('aria-expanded'), 'false');
    assert.equal(p.url(), url, 'Interacting with a badge must not open the event');
  }

  async function checkFit(width) {
    await visitor.setViewportSize({ width, height: 880 });
    await visitor.evaluate(() => document.fonts.ready);
    for (const id of [webinar, standalone]) {
      const fits = await highlight(id).evaluate((el) => {
        const type = el.parentElement.querySelector('.event-type');
        const image = el.parentElement.getBoundingClientRect();
        const a = type.getBoundingClientRect();
        const b = el.getBoundingClientRect();
        return a.left >= image.left && a.right < b.left && b.right <= image.right &&
          Math.max(a.bottom, b.bottom) <= image.bottom && type.scrollWidth <= type.clientWidth + 1 &&
          b.width === 22 && b.height === 22;
      });
      assert(fits, `Event labels and icons fit on ${id} at ${width}px on ${visitor.url()}`);
    }
  }

  async function save(id, value) {
    const [response] = await Promise.all([
      admin.waitForResponse((r) => r.request().method() === 'PATCH' && r.url() === origin + '/admin/events/' + id),
      picker(id).selectOption(value),
    ]);
    assert.equal(response.status(), 200);
    await admin.locator(`[data-event="${id}"] [role=status]`).getByText('Saved', { exact: true }).waitFor();
    await admin.reload();
    assert.equal(await picker(id).inputValue(), value, 'Selection survives a new request');
  }

  // This fixture shares only the in-memory test database. Restore its prior state even on failure.
  db.exec('SAVEPOINT event_cards; DELETE FROM event_highlights');
  try {
    await visitor.emulateMedia({ reducedMotion: 'reduce' });
    await mobile.emulateMedia({ reducedMotion: 'reduce' });
    await mobile.setViewportSize({ width: 320, height: 720 });
    for (const path of ['/', '/v2']) {
      for (const [lang, [title, numbered, single, popular, choice]] of Object.entries(labels)) {
        await visitor.goto(path + '?lang=' + lang);
        const header = visitor.locator('.section-head:has(a[href="/webinars"])');
        assert.equal(await header.locator('h2').innerText(), title);
        assert(await header.locator('a').isVisible());
        assert.equal(await card(webinar).locator('.event-type').innerText(), numbered);
        assert.equal(await card(standalone).locator('.event-type').innerText(), single);
        assert.equal(await highlight('art-of-listening').count(), 0);
        assert.equal(await visitor.locator('.site-nav [aria-current]').getAttribute('href'), '/');
        assert.equal(await visitor.locator('.site-head .brand[href="/"] .doorway').count(), 1);
        for (const id of [webinar, standalone, 'art-of-listening']) {
          assert(await card(id).locator(`h3 a[href="/webinars/${id}"]`).isVisible());
          const actions = card(id).locator('.program-actions');
          assert(await actions.locator(`a.btn-primary[href="/checkout?ids=${id}"]`).isVisible());
          assert.equal((await actions.textContent()).trim(), lang === 'ka' ? 'ვებინარზე ჩაწერა' : 'Join webinar');
          assert.equal(await actions.locator('.forward, svg:not(.btn-primary svg)').count(), 0, 'No secondary details link or chevron');
        }
        assert(await card(series).locator(`.forward[href="/modules/${series}"]`).isVisible());
        assert.equal(await visitor.locator(`.stage-actions a[href="/webinars/${standalone}"]`).count(), 1);
        await checkFit(1366);
        await checkMark(webinar, popular);
        await checkMark(standalone, choice);
        if (lang === 'ka') {
          await checkFit(path === '/' ? 741 : 901);
          await checkMark(webinar, popular, 'hover');
          await checkFit(320);
          await mobile.goto(path + '?lang=ka');
          await checkMark(standalone, choice, 'tap');
        }
      }
    }

    await admin.goto('/signup');
    await signup(admin, 'events@example.org');
    await admin.goto('/admin');
    await admin.locator('a[href="/admin/events"]').click();
    assert.equal(await picker(webinar).inputValue(), 'popular');
    assert.equal(await picker(standalone).inputValue(), 'choice');
    await save(webinar, 'limited');
    await save(series, 'new');
    await save('art-of-listening', 'bestseller');
    for (const path of ['/', '/v2']) {
      await visitor.goto(path + '?lang=ka');
      await checkFit(320);
      await checkMark(webinar, 'ადგილები შეზღუდულია');
      await checkMark(series, 'ახალი');
      await checkMark('art-of-listening', 'ბესტსელერი');
    }
    await save(webinar, 'none');
    await save(series, 'none');
    for (const path of ['/', '/v2']) {
      await visitor.goto(path + '?lang=en');
      assert.equal(await highlight(webinar).count(), 0, 'Removing the badge overrides the preview default');
      assert.equal(await highlight(series).count(), 0);
      assert.equal(await card(webinar).locator('.event-type').innerText(), labels.en[1]);
      assert.equal(await highlight(standalone).getAttribute('aria-label'), labels.en[4]);
    }
    console.log('Bilingual event cards, keyboard, hover and touch tooltips, badge editing and removal passed.');
  } finally {
    db.exec('ROLLBACK TO event_cards; RELEASE event_cards');
    await Promise.all([visitor.close(), mobile.close(), admin.close()]);
  }
}

async function reviewCarousel() {
  const { reviews: recent, rating: profileRating, count: profileCount } = preplyReviews;
  assert.equal(recent.length, 10);
  assert.equal(profileCount, 70);
  assert.equal(profileRating, 5);
  const timestamps = recent.map((review) => Date.parse(review.created));
  assert(timestamps.every((date, i) => date <= (timestamps[i - 1] ?? Infinity)), 'Newest reviews first');
  const names = recent.map(({ name }) => name);
  const unquote = (text) => text.replace(/^“([\s\S]*)”$/, '$1');
  const p = await page();
  await p.clock.install();
  await p.clock.pauseAt(new Date(Date.now() + 60_000));
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  const reviews = p.locator('#reviews');
  const track = reviews.locator('.review-track');
  const cards = track.locator('.review-card');

  // Measure the on-screen cards, including transforms, at deterministic animation frames.
  const x = async (card) => (await card.boundingBox()).x;
  async function checkLayout(across) {
    await p.evaluate(() => document.fonts.ready);
    await track.scrollIntoViewIfNeeded();
    await p.clock.runFor(100);
    const count = await track.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      return [...el.querySelectorAll('.review-card')].filter((card) => {
        const { left, right } = card.getBoundingClientRect();
        const center = (left + right) / 2;
        return center >= bounds.left && center < bounds.right;
      }).length;
    });
    assert.equal(count, across, 'Reviews across the viewport');
    assert.equal(await cards.count(), recent.length, 'Only the ten newest reviews, without duplicates');
    const summary = reviews.locator('.review-summary');
    const rating = summary.locator('.review-rating');
    const link = summary.locator('.forward');
    assert(await rating.isVisible());
    assert(await link.isVisible());
    const badgeBox = await rating.boundingBox();
    const linkBox = await link.boundingBox();
    assert(badgeBox.x + badgeBox.width <= linkBox.x, 'Badge precedes the Preply action');
    assert(Math.abs(badgeBox.y + badgeBox.height / 2 - linkBox.y - linkBox.height / 2) < 1, 'Badge and link share one row');
    assert.match(await link.getAttribute('href'), /^https:\/\/preply\.com\//);
    if ((await p.locator('html').getAttribute('lang')) === 'en') {
      const badge = (await rating.innerText()).replace(/\s+/g, ' ');
      assert(badge.includes(profileRating.toFixed(1) + ' out of 5'));
      assert(badge.includes(profileCount + ' reviews'));
      assert.match(await link.innerText(), /Reviews on Preply/);
    } else {
      assert((await rating.innerText()).includes(profileCount + ' შეფასება'));
    }
  }
  async function checkReviews() {
    const rendered = await cards.evaluateAll((nodes) =>
      nodes.map((card) => ({
        name: card.querySelector('.review-name').textContent,
        date: card.querySelector('time').dateTime,
        lang: card.querySelector('blockquote').lang,
        full: card.querySelector('[data-review-more]')?.dataset.full,
        excerpt: card.querySelector('blockquote').textContent,
        hasPhoto: !!card.querySelector('img'),
        stars: card.querySelectorAll('.review-stars svg').length,
      }))
    );
    rendered.forEach((card, i) => {
      const review = recent[i];
      assert.equal(card.name, names[i]);
      assert.equal(card.date, review.created);
      assert(review.text.includes(unquote(card.excerpt)), 'Card quotes the original text verbatim');
      assert.equal(card.lang, review.lang);
      assert.equal(card.hasPhoto, !!review.photo);
      assert.equal(card.stars, review.score);
      assert.equal(card.full ?? unquote(card.excerpt), review.text, 'Original text for review ' + (i + 1));
    });
  }
  async function stationary(card, reason) {
    const before = await x(card);
    await p.clock.runFor(1500);
    assert(Math.abs((await x(card)) - before) < 1, reason);
  }

  await p.goto('/#reviews');
  await checkLayout(3);
  await checkReviews();
  // The test server has no upstream connection. Its API and SSR use the same snapshot.
  const endpoint = '/api/reviews?lang=en';
  const response = await p.request.get(endpoint);
  assert.equal(response.status(), 200);
  const snapshot = await response.json();
  assert(snapshot.version);
  assert.equal(snapshot.version, await reviews.getAttribute('data-version'));
  assert.equal(snapshot.rating, profileRating);
  const unchanged = await p.request.get(endpoint + '&version=' + encodeURIComponent(snapshot.version));
  assert.equal(unchanged.status(), 204);
  const stat = p.locator('.stats [data-preply-rating]');
  assert.equal((await stat.innerText()).trim(), profileRating.toFixed(1));
  assert.equal(
    await reviews.locator('.review-controls, [data-review-next], [data-review-prev], [data-review-toggle]').count(),
    0
  );
  const initials = await cards.locator('.review-initial').allTextContents();
  assert(initials.every((text) => text.trim()), 'Avatar fallbacks must have an initial');
  const avatars = cards.locator('img');
  assert.equal((await avatars.count()) + initials.length, names.length);
  assert((await avatars.count()) >= 3);
  const photoIndex = recent.findIndex((review) => review.photo);
  const firstPhoto = await cards.nth(photoIndex).locator('img').evaluate((img) => img.src);
  await avatars.evaluateAll((photos) =>
    Promise.all(
      photos.map(async (img) => {
        if (!img.checkVisibility()) throw new Error('Avatar must have a visible image box');
        if (img.loading === 'lazy') throw new Error('Review photos must load eagerly');
        await img.decode();
      })
    )
  );

  // Hover leaves the glide running. Two short steps distinguish it from slide jumps.
  const middle = cards.nth(1);
  await track.hover({ position: { x: 120, y: 35 } });
  for (let i = 0; i < 2; i++) {
    const start = await x(middle);
    await p.clock.runFor(500);
    const distance = start - (await x(middle));
    assert(distance > 5 && distance < 13, 'Slow, continuous glide while hovering');
  }

  const dialog = reviews.locator('dialog#review-dialog');
  const more = cards.locator('button[data-review-more]');
  const expandedCount = await more.count();
  assert(expandedCount >= 4 && expandedCount < recent.length, 'Both short and expandable reviews');
  assert.equal(await track.locator('dialog').count(), 0);
  assert.equal((await more.first().innerText()).trim(), 'Show more');

  const geometry = () =>
    track.evaluate((el) =>
      [el, ...el.querySelectorAll('.review-card')].map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [x, y, width, height];
      })
    );
  async function readReview(index, dismiss) {
    const card = cards.nth(index);
    const opener = card.locator('[data-review-more]');
    const excerpt = card.locator('blockquote');
    const short = await excerpt.textContent();
    assert.equal(await opener.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(await opener.getAttribute('aria-controls'), 'review-dialog');
    const before = index === 0 || dismiss !== 'escape' ? await geometry() : null;
    await opener.click();
    await dialog.waitFor({ state: 'visible' });
    assert(await dialog.evaluate((el) => el.matches(':modal')), 'The full review must open as a modal');
    assert.equal((await dialog.locator('.review-name').innerText()).trim(), names[index]);
    const quote = dialog.locator('blockquote');
    const full = unquote(await quote.textContent());
    assert.equal(full, recent[index].text, 'Modal shows the complete original for ' + names[index]);
    assert(full.length > unquote(short).length, 'Dialog must show the longer review');
    assert.equal(await quote.getAttribute('lang'), await excerpt.getAttribute('lang'));
    assert.equal(await quote.evaluate((el) => el.translate), false);
    assert.equal(await excerpt.textContent(), short, 'Card keeps its excerpt while the dialog is open');
    assert(
      await dialog.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth + 1 && box.height <= innerHeight + 1;
      }),
      'Review dialog fits the viewport'
    );
    if (before) {
      await p.clock.runFor(1500);
      assert.deepEqual(await geometry(), before, 'Opening a review must not move or resize the carousel');
    }

    if (dismiss === 'escape') await p.keyboard.press('Escape');
    else if (dismiss === 'backdrop') await p.mouse.click(2, 2);
    else await dialog.locator('[data-review-close]').click();
    await dialog.waitFor({ state: 'hidden' });
    await p.clock.runFor(32);
    assert(await opener.evaluate((el) => el === document.activeElement), 'Focus returns to the review opener');
    return full;
  }

  const full = await readReview(0, 'close');
  await reviews.locator('h2').hover();
  const afterClose = await x(middle);
  await p.clock.runFor(1600);
  assert((await x(middle)) < afterClose - 5, 'Glide resumes after closing the review');
  await readReview(names.indexOf('Anca'), 'backdrop');

  // Keep the pointer held while reversing direction, then release without leaving the track.
  const box = await middle.boundingBox();
  const center = box.x + box.width / 2;
  await p.mouse.move(center, box.y + 35);
  await p.mouse.down();
  await stationary(middle, 'A press alone pauses movement');
  await p.mouse.move(center - 120, box.y + 35, { steps: 6 });
  assert((await x(middle)) < box.x - 100, 'Drag left');
  await p.mouse.move(center + 60, box.y + 35, { steps: 8 });
  assert((await x(middle)) > box.x + 40, 'Drag right');
  await p.mouse.up();
  await p.clock.runFor(1000);
  const released = await x(middle);
  await p.clock.runFor(700);
  assert((await x(middle)) < released - 5, 'Glide resumes after release');

  await reviews.locator('.review-head a').press('Tab');
  assert(await track.evaluate((el) => el.matches(':focus-visible')));
  await stationary(middle, 'Keyboard focus pauses movement');
  const focused = await x(middle);
  await track.press('Space');
  await p.clock.runFor(700);
  assert((await x(middle)) < focused - 5, 'Space resumes movement');
  await track.press('Space');
  await stationary(middle, 'Space pauses movement again');

  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.setViewportSize({ width: 800, height: 850 });
  await p.goto('/v2?lang=en#reviews');
  await checkLayout(2);
  await checkReviews();
  await p.setViewportSize({ width: 390, height: 850 });
  await checkLayout(1);
  await stationary(cards.first(), 'Reduced motion disables automatic movement');
  const left = await x(track);
  await track.press('ArrowRight');
  await p.clock.runFor(500);
  assert(Math.abs((await x(cards.nth(1))) - left) < 2, 'Keyboard advances one mobile card');
  await track.press('ArrowLeft');
  await p.clock.runFor(500);
  assert(Math.abs((await x(cards.first())) - left) < 2, 'Keyboard returns to first review');

  await track.press('End');
  assert(Math.abs((await x(cards.last())) - left) < 2, 'End shows the final review');
  await track.press('ArrowRight');
  assert(Math.abs((await x(cards.first())) - left) < 2, 'Navigation wraps to the first review');
  await track.press('ArrowLeft');
  assert(Math.abs((await x(cards.last())) - left) < 2, 'Navigation wraps in reverse');
  await track.press('Home');
  assert(Math.abs((await x(cards.first())) - left) < 2, 'Home returns to the first review');

  // Reach each of the ten most recent reviews in the one-card layout.
  let opened = 0;
  for (let index = 0; index < names.length; index++) {
    if (index) await track.press('ArrowRight');
    const card = cards.nth(index);
    assert(Math.abs((await x(card)) - left) < 2, 'Mobile can reach review ' + (index + 1));
    if (await card.locator('[data-review-more]').count()) {
      const original = await readReview(index, 'escape');
      if (!index) assert.equal(original, full);
      if (names[index] === 'e3') assert.match(original, /[а-я]/i);
      opened++;
    }
  }
  assert.equal(opened, expandedCount);

  const excerpts = () =>
    cards
      .locator('blockquote')
      .evaluateAll((items) => items.map((item) => [item.lang, item.textContent, item.translate]));
  const original = await excerpts();
  assert(original.some(([lang, text]) => lang === 'ru' && /[а-я]/i.test(text)));
  assert(original.every(([, , translate]) => !translate));

  // Simulate a new profile snapshot without replacing a review while someone is reading it.
  const update = { version: 'fixture-next', rating: 4.9 };
  const newText = 'Review refresh fixture. This second sentence is only visible in the dialog.';
  update.html = await p.evaluate(({ html, version, newText }) => {
    const section = new DOMParser().parseFromString(html, 'text/html').querySelector('#reviews');
    section.dataset.version = version;
    const badge = section.querySelector('.review-rating');
    badge.querySelector('strong').firstChild.textContent = '4.9 ';
    badge.querySelector(':scope > span').textContent = '71 reviews';
    const strip = section.querySelector('.review-strip');
    const card = strip.firstElementChild.cloneNode(true);
    card.querySelector('.review-name').textContent = 'New reviewer';
    card.querySelector('time').dateTime = '2026-12-18T11:00:00.000Z';
    card.querySelector('blockquote').textContent = '“Review refresh fixture.”';
    card.querySelector('[data-review-more]').dataset.full = newText;
    strip.lastElementChild.remove();
    strip.prepend(card);
    return section.outerHTML;
  }, { html: snapshot.html, version: update.version, newText });
  const routePattern = '**/api/reviews*';
  const refresh = (route) => {
    const query = new URL(route.request().url()).searchParams;
    return route.fulfill(query.get('version') === update.version ? { status: 204 } : { json: update });
  };
  await p.route(routePattern, refresh);
  await track.press('Home');
  await more.first().click();
  await p.mouse.move(2, 2);
  await p.clock.fastForward(60_000);
  assert(await dialog.isVisible(), 'A refresh keeps the open review in place');
  assert.equal(unquote(await dialog.locator('blockquote').textContent()), full);
  await p.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await track.press('Tab');
  assert(await more.first().evaluate((button) => button.matches(':focus-visible')));
  await p.clock.fastForward(60_000);
  assert.equal(await reviews.getAttribute('data-version'), snapshot.version, 'Refresh preserves keyboard focus');
  await more.first().blur();
  await p.clock.fastForward(60_000);
  await p.locator('#reviews[data-version="fixture-next"]').waitFor();
  assert.equal(await cards.count(), 10);
  assert.deepEqual(await cards.locator('.review-name').allTextContents(), ['New reviewer', ...names.slice(0, 9)]);
  const badge = (await reviews.locator('.review-rating').innerText()).replace(/\s+/g, ' ');
  assert.match(badge, /4\.9 out of 5/);
  assert.match(badge, /71 reviews/);
  assert.equal((await stat.innerText()).trim(), '4.9');
  const [cached] = await Promise.all([
    p.waitForResponse(routePattern),
    p.clock.fastForward(60_000),
  ]);
  assert.equal(cached.status(), 204, 'Next poll sends the refreshed version');
  await more.first().click();
  await dialog.waitFor({ state: 'visible' });
  assert.equal(unquote(await dialog.locator('blockquote').textContent()), newText);
  await p.keyboard.press('Escape');
  await p.unroute(routePattern, refresh);

  await p.route(firstPhoto, (route) => route.abort());
  await p.goto('/?lang=ka#reviews');
  assert.equal(await p.locator('html').getAttribute('lang'), 'ka');
  assert.deepEqual(await excerpts(), original, 'Changing language must preserve original reviews');
  assert.deepEqual(await cards.locator('.review-name').allTextContents(), names);
  await checkLayout(1);
  const fallback = cards.nth(photoIndex).locator('.review-initial');
  await fallback.waitFor({ state: 'visible' });
  assert.equal((await fallback.innerText()).trim(), names[photoIndex][0], 'Failed photo shows the reviewer’s initial');
  assert.match(await more.first().innerText(), /[ა-ჰ]/);
  assert.equal(await readReview(0, 'close'), full, 'Full review stays in the original language');
  await p.close();
  console.log('Ten latest reviews, profile totals, live refresh, motion, controls and original languages passed.');
}

async function animatedHome() {
  const p = await page();
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.goto('/');
  const stage = p.locator('.stage');
  const dots = stage.locator('.stage-picker button[aria-controls]');
  const slides = stage.locator('.stage-slide');
  const active = stage.locator('.stage-slide:not([inert])');
  assert.equal(await slides.count(), 2);
  assert.equal(await dots.count(), 2);
  assert.equal(await stage.locator('.stage-picker button').count(), 2);
  assert.equal(await stage.locator('.stage-toggle').count(), 0);
  assert.equal(await p.locator('main').getByText(/\$\d/).count(), 0);
  assert.equal(await p.locator('.site-nav [aria-current]').getAttribute('href'), '/');
  assert.equal(await p.locator('.site-nav a[href="#reviews"]').count(), 1);
  await stage.locator('[data-meet]').click();
  await p.waitForSelector('dialog[open] iframe');
  await p.keyboard.press('Escape');
  await p.evaluate(() => document.fonts.ready);
  async function checkSlide(index) {
    const id = await dots.nth(index).getAttribute('aria-controls');
    await p.waitForFunction((id) => {
      const slide = document.getElementById(id);
      return !slide.inert && slide.getBoundingClientRect().x === slide.closest('.stage').getBoundingClientRect().x;
    }, id);
    assert.equal(await active.getAttribute('id'), id);
    assert.equal(await dots.nth(index).getAttribute('aria-pressed'), 'true');
  }
  await checkSlide(0);
  // The visible fill itself must advance the slider, with no separate autoplay timeout.
  const fill = stage.locator('[aria-pressed="true"] .stage-dot span');
  const duration = () => fill.evaluate((el) => el.getAnimations()[0].effect.getTiming().duration);
  assert.equal(await duration(), 10_000);
  await dots.first().click();
  assert.equal(await fill.evaluate((el) => el.getAnimations()[0].playState), 'paused');
  await dots.first().click();
  assert.equal(await fill.evaluate((el) => el.getAnimations()[0].playState), 'running');

  const sculpture = active.locator('.sculpture.sculpture-ready');
  await sculpture.locator('canvas.mind-traveler').waitFor();
  const welcome = await fill.evaluate(async (el) => {
    const clock = el.getAnimations()[0];
    const layers = ['.mind-traveler', '.mind-birds', '.mind-clouds'];
    const sample = document.createElement('canvas');
    sample.width = sample.height = 160;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    async function frame(time) {
      clock.currentTime = time;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return layers.map((selector) => {
        ctx.clearRect(0, 0, 160, 160);
        ctx.drawImage(document.querySelector(selector), 0, 0, 160, 160);
        return sample.toDataURL();
      });
    }
    const blank = sample.toDataURL();
    const early = await frame(800);
    const late = await frame(6800);
    const end = await frame(9000);
    clock.currentTime = 0;
    return {
      stillLayers: layers.filter((_, i) => early[i] === late[i]),
      onSteps: early[0] !== blank && late[0] !== blank,
      entered: end[0] === blank,
    };
  });
  assert.deepEqual(welcome.stillLayers, [], 'Each welcome layer moves as the progress dot advances');
  assert(welcome.onSteps && welcome.entered, 'The climber enters the doorway before the slide changes');
  const initial = await sculpture.locator('.mind-sun').evaluate((el) => el.style.transform);
  await p.evaluate(() => scrollTo({ top: 96, behavior: 'instant' }));
  await p.waitForFunction((start) => document.querySelector('.mind-sun').style.transform !== start, initial);
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await fill.evaluate((el) => el.getAnimations()[0].finish());
  await checkSlide(1);
  assert.equal(await duration(), 10_000);
  const portal = active.locator('.portal-ready');
  await portal.locator('.portal-traveler').waitFor();
  // Seek on the actual carousel clock. Measure the red coat inside its
  // transparent canvas so we catch freezes as well as misplaced frames.
  const climb = await fill.evaluate(async (el) => {
    const clock = el.getAnimations()[0];
    const canvas = document.querySelector('.portal-traveler');
    const ctx = canvas.getContext('2d');
    const samples = [];
    for (const time of [220, 5100, 6450, 8000, 9750]) {
      clock.currentTime = time;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let bottom = -1;
      for (let i = pixels.length - 4; i >= 0; i -= 4) {
        if (pixels[i + 3] > 160 && pixels[i] > 130 && pixels[i + 1] < 80) {
          bottom = Math.floor(i / 4 / canvas.width) / canvas.height;
          break;
        }
      }
      samples.push(bottom);
    }
    clock.currentTime = 0;
    return samples;
  });
  assert(climb[0] > .8 && climb[1] < .4 && climb[1] > climb[2] && climb[2] > climb[3] &&
    climb[3] > .08 && climb[3] === climb[4],
    'Traveler climbs the trail and stairs, then rests at Athena for the final two seconds');
  await fill.evaluate((el) => el.getAnimations()[0].finish());
  await checkSlide(0);
  assert.equal(await duration(), 10_000);
  // A small pull follows the pointer, then snaps back without changing slides.
  const heading = await active.locator('h1').boundingBox();
  const x = Math.round(heading.x + heading.width * 0.7);
  const y = heading.y + heading.height * 0.25;
  const start = (await slides.first().boundingBox()).x;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - 7, y);
  await p.evaluate(() => new Promise(requestAnimationFrame));
  const travel = start - (await slides.first().boundingBox()).x;
  assert(Math.abs(travel - 7) < 2, 'A 7px pull moves the banner with the pointer');
  await p.mouse.up();
  await checkSlide(0);

  // A deliberate pull completes while still held. Returning to the origin cannot undo it.
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - 24, y, { steps: 3 });
  await checkSlide(1);
  for (const dx of [40, -52, 0]) {
    await p.mouse.move(x + dx, y, { steps: 3 });
    await checkSlide(1);
  }
  await p.mouse.up();
  await checkSlide(1);
  await p.mouse.down();
  await p.mouse.move(x + 16, y, { steps: 2 });
  await checkSlide(0);
  await p.mouse.up();
  await checkSlide(0);

  // Fast flicks can send just a press and release. Change direction before
  // the previous animation settles and check each choice, not just the last.
  const mouse = await p.context().newCDPSession(p);
  async function flick(startX, endX, y) {
    await mouse.send('Input.dispatchMouseEvent', {
      type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, x: startX, y,
    });
    await mouse.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, x: endX, y,
    });
  }
  for (const index of [1, 0, 1]) {
    await flick(index ? 950 : 750, index ? 750 : 950, y);
    assert.equal(await dots.nth(index).getAttribute('aria-pressed'), 'true', 'Fast flick selects its slide');
    await p.evaluate(() => new Promise(requestAnimationFrame));
  }
  await checkSlide(1);
  const button = await active.locator('.btn-primary').boundingBox();
  await flick(button.x + 25, button.x + 105, button.y + 20);
  await checkSlide(0);
  assert.equal(p.url(), origin + '/', 'A fast swipe across Join webinar never opens checkout');
  await mouse.detach();
  for (const index of [1, 0, 1]) {
    await dots.nth(index).click();
    assert.equal(await dots.nth(index).getAttribute('aria-pressed'), 'true', 'Dots can interrupt a transition');
  }
  await checkSlide(1);
  for (const index of [0, 1, 0]) {
    await p.mouse.click(955, y);
    assert.equal(await dots.nth(index).getAttribute('aria-pressed'), 'true', 'Each click on the artwork advances once');
  }
  await checkSlide(0);
  await p.mouse.wheel(20, 0);
  await dots.nth(1).and(p.locator('[aria-pressed="true"]')).waitFor();
  await p.mouse.wheel(-20, 0);
  await checkSlide(0);

  // One trackpad gesture, including its momentum, advances just one banner.
  for (const dx of [14, 12, 9, 6, 3, 2]) await p.mouse.wheel(dx, 0);
  await checkSlide(1);
  await p.mouse.wheel(-14, 0);
  await checkSlide(0);
  await p.mouse.wheel(0, 90);
  await checkSlide(1);
  assert.equal(await p.evaluate(() => scrollY), 0, 'First downward wheel advances the hero only');
  await p.mouse.wheel(0, 90);
  await p.waitForFunction(() => scrollY > 0);
  await p.waitForFunction(() => document.querySelector('.portal-sun')?.style.transform !== 'translate(0%, 0%)');
  await checkSlide(1);
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await p.waitForFunction(() => document.querySelector('.portal-sun')?.style.transform === 'translate(0%, 0%)');
  await dots.first().click();
  await checkSlide(0);
  await p.setViewportSize({ width: 390, height: 844 });
  // Real touch transfers implicit pointer capture from the heading to the track.
  const touch = await p.context().newCDPSession(p);
  const mobileHeading = await active.locator('h1').boundingBox();
  const yTouch = mobileHeading.y + mobileHeading.height / 3;
  for (const [type, xTouch] of [['touchStart', 310], ['touchMove', 240], ['touchMove', 130]]) {
    await touch.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: xTouch, y: yTouch }] });
  }
  await checkSlide(1);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 310, y: yTouch }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await checkSlide(1);
  // A small reverse swipe on the illustration is enough to return to the welcome slide.
  for (const [type, xTouch] of [['touchStart', 150], ['touchMove', 160], ['touchMove', 169]]) {
    await touch.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: xTouch, y: 220 }] });
  }
  await checkSlide(0);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  await checkSlide(0);
  await stage.focus();
  await p.keyboard.press('ArrowRight');
  await checkSlide(1);

  const item = (await active.locator('.btn-outline').getAttribute('href')).split('/').pop();
  const join = active.locator('.btn-primary');
  assert.equal((await join.innerText()).trim(), 'Join webinar');
  assert.equal(await join.getAttribute('href'), '/checkout?ids=' + item);
  await join.click();
  await p.waitForURL(origin + '/checkout?ids=' + item);
  assert.equal(await p.locator('input[name="session"]:checked').inputValue(), item);
  await p.close();
}

try {
  const p = await page(),
    admin = await page(),
    email = 'test@example.org';
  await p.goto('/');
  await p.click('[data-meet]');
  await p.waitForSelector('dialog[open] iframe');
  await p.click('dialog [data-start="40"]');
  assert.match(await p.getAttribute('dialog iframe', 'src'), /start=40/);
  await p.keyboard.press('Escape');
  await p.click('.stage-actions a[href="/webinars"]');
  assert.equal(await p.locator('article.tile').count(), 6);
  await p.click('.pager a[aria-label="Next"]');
  assert.match(p.url(), /page=2/);
  await p.click('.filters a[href*="single"]');
  assert.equal(await p.locator('article.tile').count(), 2);
  await p.click('.site-nav a[href="/modules"]');
  await p.click('a[href="/modules/communication-and-conflict"]');
  assert.equal(await p.locator('.outline li').count(), 5);
  await p.click('.outline a[href="/webinars/difficult-conversations"]');
  assert.equal(await p.locator('.outline li').count(), 5);
  assert(!(await p.content()).includes('test-private'));
  await p.click('.join-box .btn-primary');
  assert.equal(await p.textContent('[data-total]'), '$29');
  await p.click('[open] [data-all]');
  assert.equal(await p.textContent('[data-total]'), '$145');
  await p.uncheck('[value=art-of-listening]');
  assert.equal(await p.textContent('[data-total]'), '$116');
  await p.click('#selection [type=submit]');
  await p.click('.nav-signup');
  await signup(p, email);
  await p.waitForSelector('#selection[data-user=yes]');
  assert.equal(await p.textContent('[data-total]'), '$116');
  await p.check('[name=newsletter]');
  await p.click('#selection [type=submit]');
  await p.waitForSelector('[data-address]:visible');
  assert.equal(await p.textContent('[data-address]'), process.env.USDT_BEP20_ADDRESS);
  assert.equal(await p.textContent('[data-state]'), 'Transfer 116.00 USDT');
  assert((await p.getAttribute('[data-qr]', 'src')).startsWith('data:image/png'));
  await p.fill('#transaction [name=hash]', '0x' + 'ab'.repeat(32));
  await p.click('#transaction [type=submit]');
  await p.waitForSelector('[data-state]:has-text("Transfer in review")');
  const detail = '/account/webinars/difficult-conversations';
  const unauthorized = await p.request.get(detail);
  assert.equal(unauthorized.status(), 404);
  await admin.goto('/signup');
  await signup(admin, 'reviewer@example.org');
  await admin.goto('/admin/orders');
  assert.equal(await admin.textContent('.table tbody .number strong'), '$116');
  await admin.click('.table .row-link');
  await admin.click('[value=mark-paid]');
  await admin.click('.modal [value=yes]');
  await admin.waitForSelector('[data-review]', { state: 'detached' });
  await p.goto(detail);
  assert.equal(await p.locator('a[href="https://example.org/private-session"]').count(), 1);
  assert.equal(await p.locator('a[href="https://t.me/test-private-group"]').count(), 1);
  assert(!(await p.content()).includes('test-private-drive'));
  assert.equal((await p.request.get('/account/webinars/art-of-listening')).status(), 404);
  assert.equal((await admin.request.get(detail)).status(), 404);
  await p.goto('/account/history');
  assert.match(await p.innerText('main'), /Paid/);
  assert.equal(await p.textContent('.dash-amount strong'), '$116');
  assert(devOutbox.some((message) => message.to === email && message.text.includes('116.00 USD')));
  await p.goto('/webinars/difficult-conversations');
  assert.equal(await p.textContent('.join-box strong'), 'Enrolled');
  assert.equal(await p.getAttribute('.join-box .btn-primary', 'href'), detail);
  assert.doesNotMatch(await p.innerText('main'), /\$\d/);
  await p.goto('/modules/communication-and-conflict');
  assert.equal(await p.getAttribute('.join-box .btn-primary', 'href'), '/checkout?ids=art-of-listening');
  assert.doesNotMatch(await p.innerText('main'), /\$\d/);
  await p.goto('/account/profile');
  assert.equal(await p.isChecked('#dash-profile [name=newsletter]'), true);
  await p.fill('#dash-profile [name=name]', 'New Name');
  await p.click('#dash-profile [type=submit]');
  await p.waitForSelector('text=Changes saved.');
  await p.click('.dash-side [data-signout]');
  await p.waitForURL(origin + '/');
  await p.goto('/forgot');
  await p.fill('#email', email);
  await p.click('#auth-form [type=submit]');
  await p.waitForSelector('.auth-result:visible');
  await p.goto(mail(email, '/reset'));
  await p.fill('#password', 'new password');
  await p.fill('#confirm', 'new password');
  await p.click('#auth-form [type=submit]');
  await p.waitForURL(origin + '/account');
  await p.goto(mail(email, '/unsubscribe'));
  await p.click('#auth-form [type=submit]');
  await p.waitForSelector('.auth-result:visible');
  assert.equal((await (await p.request.get('/api/auth/me')).json()).newsletter, false);
  console.log('Enrollment, access control, payment review, newsletter and account flows passed.');

  await eventCards();
  await reviewCarousel();
  await animatedHome();
  const visitor = await page();
  await headerMenus(visitor, p);
  const urls = (await (await visitor.request.get('/sitemap.xml')).text()).match(/(?<=<loc>)[^<]+/g);
  const legal = {
    '/terms': { en: 'Terms & Conditions', ka: 'წესები და პირობები' },
    '/privacy': { en: 'Privacy Policy', ka: 'კონფიდენციალურობის პოლიტიკა' },
  };
  const pages = [
    ...Object.keys(legal),
    '/v2',
    '/signup',
    '/signin',
    '/forgot',
    '/checkout?ids=difficult-conversations',
    '/webinars?page=2',
    ...urls.filter((u) => !u.includes('?')).map((u) => new URL(u).pathname),
  ];
  for (const lang of ['en', 'ka']) {
    for (const path of pages) {
      const response = await visitor.goto(path + (path.includes('?') ? '&' : '?') + 'lang=' + lang);
      assert.equal(response.status(), 200);
      assert.equal(await visitor.getAttribute('html', 'lang'), lang);
      assert.equal(await visitor.locator('h1').count(), 1);
      if (legal[path]) {
        assert.equal(await visitor.textContent('h1'), legal[path][lang]);
        assert.match(await visitor.getAttribute('meta[name="robots"]', 'content'), /\bnoindex\b/i);
      }
      await visitor.evaluate(() => document.fonts.ready);
      const newsletter = ['/', '/v2', '/webinars', '/modules', '/about'].includes(path.split('?')[0])
        ? visitor.locator('.letter')
        : null;
      if (newsletter) {
        const art = newsletter.locator('img.letter-art[src="/media/newsletter.webp"][alt=""]');
        await art.scrollIntoViewIfNeeded();
        await art.evaluate((img) => img.decode());
      }
      for (const width of [320, 390, 768, 1000, 1280, 1440]) {
        await visitor.setViewportSize({ width, height: 860 });
        const issue = await visitor.evaluate(pageLayoutIssue);
        if (issue) errors.push([path, lang, width, issue]);
        if (newsletter) {
          const problem = await newsletter.evaluate(newsletterLayout);
          if (problem) errors.push([path, lang, width, problem]);
        }
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log(`Checked ${pages.length} routes × 2 languages × 6 viewport widths.`);
} finally {
  await browser.close();
  server.close();
  db.close();
}
