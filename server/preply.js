import { createHash } from 'node:crypto';
import fallback from './preply-reviews.json' with { type: 'json' };

const tutorId = 321554;
export const preply = 'https://preply.com/en/tutor/' + tutorId;
const limit = 10;
const interval = 5 * 60_000;

function preview(text) {
  if (text.length <= 80) return;
  const sentence = text.match(/^.{20,78}?[.!?](?=\s)/u);
  if (sentence) return sentence[0];
  const words = Array.from(text).slice(0, 78).join('');
  return words.replace(/\s+\S*$/, '').trimEnd() + '…';
}

function reviewCard(row) {
  const name = row.user?.firstName?.trim() || null;
  const created = new Date(row.created).toISOString();
  const text = row.content.trim();
  const score = Number(row.score);
  if (!text || !Number.isInteger(score) || score < 1 || score > 5) throw new Error('Invalid Preply review');
  const lang = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(row.language || '') ? row.language : 'und';

  // Keep the hand-selected quotes and local avatars for matching, unchanged reviews.
  const original = fallback.reviews.find((item) => item.created === created && item.name === name);
  const avatar = row.user?.profile?.avatarUrlHttps;
  const card = { name, created, score, lang, text };
  if (name && typeof avatar === 'string' && /^https:\/\/avatars\.preply\.com\/i\/logos\/[\w.-]+$/.test(avatar)) {
    card.photo = original?.photo || avatar;
  }
  const excerpt = original?.text === text ? original.excerpt : preview(text);
  if (excerpt) card.excerpt = excerpt;
  return card;
}

// The public profile includes both the tutor-wide numbers and original-language
// reviews. Its JSON-LD review bodies can contain English translations instead.
function parseProfile(html) {
  const script = html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!script) throw new Error('Missing Preply profile data');
  const { tutor, reviews } = JSON.parse(script[1]).props.pageProps;
  const count = Number(tutor.numberReviews);
  const rating = Number(tutor.averageScore);
  if (
    Number(tutor.id) !== tutorId ||
    !Number.isInteger(count) ||
    count < 1 ||
    !(rating >= 1 && rating <= 5) ||
    !Array.isArray(reviews)
  ) {
    throw new Error('Invalid Preply profile');
  }

  const unique = new Map();
  for (const row of reviews) {
    if (row.id == null || !Number.isFinite(Date.parse(row.created))) throw new Error('Invalid Preply review date or ID');
    unique.set(row.id, row);
  }
  const size = Math.min(count, limit);
  if (unique.size < size || unique.size > count) throw new Error('Incomplete Preply review list');
  const newest = [...unique.values()]
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created) || b.id - a.id)
    .slice(0, size);
  return { rating, count, reviews: newest.map(reviewCard) };
}

function versioned(snapshot) {
  const version = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex').slice(0, 16);
  return { ...snapshot, version };
}

export function createReviewFeed(db, fetchPage = fetch) {
  const cached = db.prepare('SELECT snapshot, checked_at FROM preply_feed WHERE profile = ?').get(preply);
  let current = versioned(cached ? JSON.parse(cached.snapshot) : fallback);
  let lastCheck = cached?.checked_at ?? 0;
  let pending;

  async function update() {
    const response = await fetchPage(preply, {
      headers: { Accept: 'text/html', 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(15_000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Preply returned HTTP ' + response.status);
    const snapshot = parseProfile(await response.text());
    const checkedAt = Date.now();
    db.prepare(
      `INSERT INTO preply_feed (profile, checked_at, snapshot) VALUES (?, ?, ?)
       ON CONFLICT(profile) DO UPDATE SET checked_at = excluded.checked_at, snapshot = excluded.snapshot`
    ).run(preply, checkedAt, JSON.stringify(snapshot));
    lastCheck = checkedAt;
    current = versioned(snapshot);
    return current;
  }

  function refresh() {
    pending ??= update().finally(() => {
      pending = null;
    });
    return pending;
  }

  function start() {
    let timer;
    let delay = interval;
    async function tick() {
      try {
        await refresh();
        delay = interval;
      } catch (error) {
        console.warn('[Preply] Keeping previous reviews.', error.message);
        delay = Math.min(delay * 2, 60 * 60_000);
      }
      if (timer) timer = setTimeout(tick, delay).unref();
    }
    // A server restart should not trigger repeated upstream requests.
    const remaining = Math.max(0, Math.min(interval, lastCheck + interval - Date.now()));
    timer = setTimeout(tick, remaining).unref();
    return () => {
      clearTimeout(timer);
      timer = null;
    };
  }

  return {
    get current() {
      return current;
    },
    refresh,
    start,
  };
}
