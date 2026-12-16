// Newsletter sign-up. Every subscriber is kept here AND added to a Brevo contact list,
// so Elizbar writes and sends newsletters from Brevo (Campaigns), using the template in emails/newsletter.html.
// Brevo adds the unsubscribe link and handles unsubscribes.
import { config } from './config.js';
import { requireAdmin } from './auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addToBrevo(email, name) {
  if (!config.brevo.apiKey || !config.brevoNewsletterListId) return { dev: true };
  const r = await fetch('https://api.brevo.com/v3/contacts', {
    method: 'POST',
    headers: { 'api-key': config.brevo.apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ email, attributes: name ? { FIRSTNAME: name } : undefined, listIds: [config.brevoNewsletterListId], updateEnabled: true }),
  });
  if (!r.ok && r.status !== 204) throw new Error(`Brevo contacts ${r.status}: ${await r.text()}`);
  return { ok: true };
}

export function newsletterRoutes(app, db) {
  const ins = db.prepare('INSERT INTO newsletter_subscribers (email, name, source) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING');
  const subscribe = async (email, name, source) => { ins.run(email, name || null, source); await addToBrevo(email, name); };

  app.post('/api/newsletter/subscribe', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim().slice(0, 80);
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'invalid_email', message: 'Enter a valid email address.' });
    try { await subscribe(email, name, 'form'); } catch (e) { console.error('[newsletter]', e.message); return res.status(502).json({ error: 'provider_error', message: 'Could not subscribe right now. Try again later.' }); }
    res.json({ ok: true });
  });

  app.get('/api/admin/subscribers', requireAdmin, (_req, res) => res.json({ items: db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all() }));

  return { onSignup: (user) => subscribe(user.email, user.name, 'signup') };
}
