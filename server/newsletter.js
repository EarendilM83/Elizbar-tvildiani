import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
import { sendEmail } from './email.js';
import { requireAdmin, validEmail, limited } from './auth.js';

export function subscribed(db, email) {
  return !!db.prepare('SELECT 1 FROM newsletter_subscribers WHERE email = ?').get(email);
}

function signature(value) {
  return createHmac('sha256', config.sessionSecret)
    .update('newsletter-unsubscribe:' + value)
    .digest('base64url');
}

export function unsubscribeLink(email, lang = 'en') {
  const value = Buffer.from(email).toString('base64url');
  return `${config.baseUrl}/unsubscribe?token=${value}.${signature(value)}&lang=${lang === 'ka' ? 'ka' : 'en'}`;
}

function signedEmail(token) {
  if (typeof token !== 'string' || !/^[\w-]{1,400}\.[\w-]{43}$/.test(token)) return;
  const [value, mac] = token.split('.');
  if (!timingSafeEqual(Buffer.from(signature(value)), Buffer.from(mac))) return;
  return Buffer.from(value, 'base64url').toString();
}

// Only change membership of the designated marketing list. Transactional mail is separate.
async function syncContact(email, name, add) {
  const list = config.brevoNewsletterListId;
  if (!config.brevo.apiKey || !list || process.env.NODE_ENV === 'test') return;
  const path = add ? '' : `/lists/${list}/contacts/remove`;
  const body = add
    ? { email, attributes: name ? { FIRSTNAME: name } : undefined, listIds: [list], updateEnabled: true }
    : { emails: [email] };
  const response = await fetch('https://api.brevo.com/v3/contacts' + path, {
    method: 'POST',
    headers: { 'api-key': config.brevo.apiKey, 'content-type': 'application/json', accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Newsletter sync failed (${response.status})`);
}

export async function subscribe(db, email, name, source = 'form', lang = 'en') {
  await syncContact(email, name, true);
  const result = db
    .prepare(
      `INSERT INTO newsletter_subscribers (email, name, source, lang)
    VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING`
    )
    .run(email, name || null, source, lang);
  if (!result.changes) return;
  const link = unsubscribeLink(email, lang);
  const welcome =
    lang === 'ka'
      ? {
          subject: 'გმადლობთ გამოწერისთვის',
          text: `ახლა ელფოსტით მიიღებთ სიახლეებს ვებინარების, მოდულებისა და შეთავაზებების შესახებ.\n\nგამოწერის გაუქმება\n${link}`,
        }
      : {
          subject: 'Thanks for subscribing',
          text: `I’ll send you updates about new webinars, modules and offers.\n\nElizbar\n\nUnsubscribe\n${link}`,
        };
  try {
    await sendEmail({ to: email, name, ...welcome });
  } catch (err) {
    console.error('[newsletter welcome]', err.message);
  }
}

export async function unsubscribe(db, email) {
  db.prepare('DELETE FROM newsletter_subscribers WHERE email = ?').run(email);
  db.prepare('DELETE FROM checkout_intents WHERE user_id = (SELECT id FROM users WHERE email = ?)').run(email);
  await syncContact(email, '', false);
}

export function newsletterRoutes(app, db) {
  if (
    !db
      .prepare('PRAGMA table_info(newsletter_subscribers)')
      .all()
      .some((c) => c.name === 'lang')
  )
    db.exec("ALTER TABLE newsletter_subscribers ADD COLUMN lang TEXT NOT NULL DEFAULT 'en'");

  app.post('/api/newsletter/subscribe', async (req, res) => {
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const name = String(req.body?.name || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 80);
    if (!validEmail(email)) return res.status(400).json({ error: 'invalid_email' });
    if (limited('newsletter:' + req.ip)) return res.status(429).json({ error: 'too_many_tries' });
    try {
      await subscribe(db, email, name, 'form', req.lang);
      res.json({ ok: true });
    } catch (err) {
      console.error('[newsletter]', err.message);
      res.status(502).json({ error: 'provider_error' });
    }
  });

  app.post('/api/newsletter/unsubscribe', async (req, res) => {
    const email = signedEmail(req.body?.token);
    const ka = req.lang === 'ka';
    if (!email)
      return res
        .status(400)
        .json({ error: 'invalid_token', message: ka ? 'ბმული არასწორია.' : 'This unsubscribe link is invalid.' });
    try {
      await unsubscribe(db, email);
      res.json({ ok: true });
    } catch (err) {
      console.error('[unsubscribe]', err.message);
      res
        .status(502)
        .json({
          error: 'provider_error',
          message: ka ? 'გთხოვთ, სცადოთ ხელახლა.' : 'We couldn’t update the mailing list. Please try again.',
        });
    }
  });

  app.get('/api/admin/subscribers', requireAdmin, (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all() });
  });
  return {
    onSignup: (user) => subscribe(db, user.email, user.name, 'signup', user.lang),
    subscribed: (email) => subscribed(db, email),
    preference: (user, enabled) =>
      enabled ? subscribe(db, user.email, user.name, 'profile', user.lang) : unsubscribe(db, user.email),
  };
}
