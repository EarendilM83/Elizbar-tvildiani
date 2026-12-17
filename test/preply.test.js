import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createReviewFeed } from '../server/preply.js';

function review(id) {
  const day = String(id === 12 ? 11 : id).padStart(2, '0');
  return {
    id,
    created: `2026-12-${day}T${id === 12 ? '18' : '10'}:59:45.521981+00:00`,
    score: 5,
    language: 'en',
    content: 'Review ' + id,
    user: {
      firstName: 'Reader ' + id,
      profile: { avatarUrlHttps: 'https://static.preply.com/images/avatar-placeholder.png' },
    },
  };
}

function setup(t) {
  const db = openDb(':memory:');
  t.after(() => db.close());
  const tutor = { id: 321554, averageScore: 4.8, numberReviews: 82 };
  const reviews = Array.from({ length: 12 }, (_, i) => review(i + 1));
  const page = { tutor, reviews };
  const fetchPage = t.mock.fn(async () => response(page));
  const restore = () => createReviewFeed(db, fetchPage);
  return { feed: restore(), restore, fetchPage, page };
}

function response(pageProps, status = 200) {
  const json = JSON.stringify({ props: { pageProps } });
  return new Response(`<script id="__NEXT_DATA__" type="application/json">${json}</script>`, {
    status,
    headers: { 'Content-Type': 'text/html' },
  });
}

test('Preply uses the profile aggregate and the ten newest original reviews, including same-day entries', async (t) => {
  const { feed, page } = setup(t);
  page.reviews[10].id = 120; // The earlier review on the same date has the larger ID.
  const newest = page.reviews[11];
  newest.content = 'I found the explanations especially helpful. ' + 'More about my experience. '.repeat(5).trim();
  newest.user.profile.avatarUrlHttps = 'https://avatars.preply.com/i/logos/reader.jpg';
  const anonymous = page.reviews[9];
  anonymous.user.firstName = '';
  anonymous.language = 'ru';
  anonymous.content = 'Очень важно, когда умеют слышать.';
  anonymous.translations = [{ language: 'en', content: 'Translated text' }];

  await feed.refresh();
  const { count, rating, reviews } = feed.current;
  assert.equal(count, 82);
  assert.equal(rating, 4.8);
  assert.ok(reviews.every((r) => r.score === 5));
  assert.deepEqual(
    reviews.map((r) => r.created),
    page.reviews.slice(2).reverse().map((r) => new Date(r.created).toISOString())
  );
  assert.equal(reviews[0].text, newest.content);
  assert.equal(reviews[0].excerpt, 'I found the explanations especially helpful.');
  assert.equal(reviews[0].photo, newest.user.profile.avatarUrlHttps);
  assert.ok(!reviews[1].photo);
  assert.equal(reviews[2].name, null);
  assert.equal(reviews[2].lang, 'ru');
  assert.equal(reviews[2].text, anonymous.content);
  assert.ok(!reviews[2].photo);
});

test('Preply shares concurrent refreshes, versions feed changes and restores the latest snapshot', async (t) => {
  const { feed, page, fetchPage, restore } = setup(t);
  await Promise.all([feed.refresh(), feed.refresh()]);
  assert.equal(fetchPage.mock.callCount(), 1);
  const { version, reviews } = feed.current;
  assert.equal(typeof version, 'string');
  assert.ok(version.length);
  page.reviews.reverse();
  await feed.refresh();
  assert.equal(fetchPage.mock.callCount(), 2);
  assert.equal(feed.current.version, version);

  page.tutor.numberReviews++;
  await feed.refresh();
  assert.notEqual(feed.current.version, version);
  assert.equal(feed.current.count, 83);
  const countOnly = feed.current.version;
  page.reviews.push(review(13));
  await feed.refresh();
  assert.notEqual(feed.current.version, countOnly);
  assert.equal(feed.current.reviews[0].text, 'Review 13');
  assert.deepEqual(feed.current.reviews.slice(1), reviews.slice(0, 9));
  assert.deepEqual(restore().current, feed.current);
  assert.equal(fetchPage.mock.callCount(), 4);
});

test('Preply rejects invalid responses without replacing the last good snapshot', async (t) => {
  const { feed, fetchPage, page, restore } = setup(t);
  await feed.refresh();
  const good = structuredClone(feed.current);
  for (const invalid of [
    response(page, 503),
    new Response('<html>Missing profile</html>'),
    response({ ...page, tutor: { ...page.tutor, id: 999 } }),
    response({ ...page, reviews: page.reviews.slice(0, 1) }),
  ]) {
    fetchPage.mock.mockImplementationOnce(async () => invalid);
    await assert.rejects(feed.refresh());
    assert.deepEqual(feed.current, good);
    assert.deepEqual(restore().current, good);
  }
});

test('Preply automatically picks up a new review after five minutes without a visitor request', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  const { feed, page, fetchPage, restore } = setup(t);
  const stop = feed.start();
  t.mock.timers.tick(1);
  await new Promise(setImmediate);
  assert.equal(fetchPage.mock.callCount(), 1);
  stop();

  // A restart uses the previous check time and does not trigger an extra poll.
  const restarted = restore();
  const cancel = restarted.start();
  t.after(cancel);
  page.reviews.push(review(13));
  page.tutor.numberReviews++;
  page.tutor.averageScore = 4.7;
  t.mock.timers.tick(299_999);
  assert.equal(fetchPage.mock.callCount(), 1);
  t.mock.timers.tick(1);
  await new Promise(setImmediate);
  assert.equal(fetchPage.mock.callCount(), 2);
  assert.equal(restarted.current.count, 83);
  assert.equal(restarted.current.rating, 4.7);
  assert.equal(restarted.current.reviews.length, 10);
  assert.equal(restarted.current.reviews[0].text, 'Review 13');
});
