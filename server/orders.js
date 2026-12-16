import { randomBytes } from 'node:crypto';
import express from 'express';
import { config } from './config.js';
import { getProduct, listProducts } from './catalog.js';
import { getProvider, listMethods } from './payments/index.js';
import { stripeProvider } from './payments/stripe.js';
import { paypalProvider } from './payments/paypal.js';
import { TX_HASH_RE } from './payments/crypto.js';
import { requireUser, requireAdmin } from './auth.js';
import { sendEmail, emails } from './email.js';
import { eventFor, ics, googleLink } from './calendar.js';

export function orderRoutes(app, db) {
  const q = {
    insert: db.prepare('INSERT INTO orders (id, user_id, product_id, product_name, amount_cents, currency, provider) VALUES (?,?,?,?,?,?,?)'),
    setRef: db.prepare('UPDATE orders SET provider_ref = ? WHERE id = ?'),
    get: db.prepare('SELECT * FROM orders WHERE id = ?'),
    mine: db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC'),
    all: db.prepare('SELECT o.*, u.email FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC LIMIT 500'),
    paid: db.prepare("UPDATE orders SET status = 'paid', paid_at = datetime('now') WHERE id = ? AND status != 'paid'"),
    setStatus: db.prepare('UPDATE orders SET status = ? WHERE id = ?'),
    setTx: db.prepare("UPDATE orders SET provider_ref = ?, status = 'awaiting_confirmation' WHERE id = ?"),
    webinar: db.prepare('SELECT * FROM webinars WHERE id = ?'),
    user: db.prepare('SELECT * FROM users WHERE id = ?'),
  };

  async function markPaid(order) {
    if (q.paid.run(order.id).changes) {
      const fresh = q.get.get(order.id);
      const user = q.user.get(fresh.user_id);
      try { await sendEmail({ to: user.email, name: user.name, ...emails.receipt(fresh) }); } catch (e) { console.error('[receipt]', e.message); }
    }
  }

  // Public view of an order, with webinar details and calendar links once it is paid.
  function view(o) {
    const out = { id: o.id, productId: o.product_id, productName: o.product_name, amount: o.amount_cents / 100, currency: o.currency, provider: o.provider, status: o.status, createdAt: o.created_at, paidAt: o.paid_at };
    const m = /^webinar-(\d+)$/.exec(o.product_id);
    if (m) {
      const w = q.webinar.get(Number(m[1]));
      if (w) {
        out.webinar = { title: w.title, slug: w.slug, startsAt: w.starts_at, durationMin: w.duration_min };
        if (o.status === 'paid') {
          out.webinar.meetingUrl = w.meeting_url || null;
          const ev = eventFor(w, config.baseUrl);
          if (ev) out.calendar = { ics: `/api/orders/${o.id}/calendar.ics`, google: googleLink(ev) };
        }
      }
    }
    return out;
  }

  const own = (req, res) => {
    const o = q.get.get(String(req.params.id));
    if (!o || o.user_id !== req.user.id) { res.status(404).json({ error: 'not_found' }); return null; }
    return o;
  };

  app.get('/api/products', (_req, res) => res.json({ items: listProducts(db), currency: config.currency }));
  app.get('/api/payments/methods', (_req, res) => res.json({ methods: listMethods() }));

  app.post('/api/orders', requireUser, async (req, res) => {
    const product = getProduct(db, req.body?.productId);
    if (!product) return res.status(404).json({ error: 'unknown_product', message: 'This item is not for sale right now.' });
    const provider = getProvider(req.body?.provider);
    if (!provider || !provider.enabled()) return res.status(503).json({ error: 'method_unavailable', message: 'This payment method is not available yet.' });
    const id = 'ord_' + randomBytes(9).toString('base64url');
    q.insert.run(id, req.user.id, product.id, product.name, product.priceCents, config.currency, provider.id);
    const order = { ...q.get.get(id), email: req.user.email };
    try {
      const r = await provider.start(order);
      if (r.providerRef) q.setRef.run(r.providerRef, id);
      res.status(201).json({ order: view(q.get.get(id)), redirectUrl: r.redirectUrl || null, crypto: r.crypto || null });
    } catch (e) {
      q.setStatus.run('failed', id);
      console.error(`[order ${provider.id}]`, e.message);
      res.status(e.status || 502).json({ error: 'provider_error', message: 'The payment could not be started. Try again or pick another method.' });
    }
  });

  app.get('/api/orders', requireUser, (req, res) => res.json({ items: q.mine.all(req.user.id).map(view) }));

  app.get('/api/orders/:id', requireUser, async (req, res) => {
    let o = own(req, res); if (!o) return;
    if (o.provider === 'stripe' && o.status === 'pending' && stripeProvider.enabled()) {
      try { if (await stripeProvider.check(o)) { await markPaid(o); o = q.get.get(o.id); } } catch (e) { console.error('[stripe check]', e.message); }
    }
    res.json({ order: view(o) });
  });

  // Buyer pastes the USDT transaction hash; Elizbar gets an email to check it.
  app.post('/api/orders/:id/crypto-tx', requireUser, async (req, res) => {
    const o = own(req, res); if (!o) return;
    if (o.provider !== 'usdt_bep20' || o.status === 'paid') return res.status(400).json({ error: 'not_allowed' });
    const tx = String(req.body?.txHash || '').trim();
    if (!TX_HASH_RE.test(tx)) return res.status(400).json({ error: 'invalid_tx', message: 'Paste the transaction hash: 0x followed by 64 characters.' });
    q.setTx.run(tx, o.id);
    const admins = [config.brevo.adminEmail, ...config.adminEmails].filter(Boolean);
    for (const to of new Set(admins)) { try { await sendEmail({ to, ...emails.cryptoReported(q.get.get(o.id), req.user) }); } catch (e) { console.error(e.message); } }
    res.json({ order: view(q.get.get(o.id)) });
  });

  app.get('/api/orders/:id/calendar.ics', requireUser, (req, res) => {
    const o = own(req, res); if (!o) return;
    const m = /^webinar-(\d+)$/.exec(o.product_id);
    const ev = o.status === 'paid' && m && eventFor(q.webinar.get(Number(m[1])), config.baseUrl);
    if (!ev) return res.status(404).json({ error: 'no_event' });
    res.type('text/calendar').attachment(`${o.product_id}.ics`).send(ics(ev));
  });

  // PayPal sends the buyer back here after they approve.
  app.get('/api/paypal/return', requireUser, async (req, res) => {
    const o = q.get.get(String(req.query.order || ''));
    if (!o || o.user_id !== req.user.id || o.provider !== 'paypal') return res.redirect('/account.html');
    try { if (o.status !== 'paid' && (await paypalProvider.capture(o))) await markPaid(o); }
    catch (e) { console.error('[paypal capture]', e.message); }
    res.redirect(`/success.html?order=${o.id}`);
  });

  // Stripe webhook (raw body, registered before express.json in index.js).
  app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
    if (!config.stripe.webhookSecret) return res.status(503).end();
    let ev;
    try { ev = stripeProvider.parseWebhook(req.body, req.get('stripe-signature')); } catch (e) { return res.status(400).send(`Webhook error: ${e.message}`); }
    if (ev?.orderId) {
      const o = q.get.get(ev.orderId);
      if (o && o.provider === 'stripe' && ev.amount === o.amount_cents && ev.currency === o.currency.toLowerCase()) await markPaid(o);
    }
    res.json({ received: true });
  });

  // Admin: list orders, confirm a USDT payment, cancel.
  app.get('/api/admin/orders', requireAdmin, (_req, res) => res.json({ items: q.all.all().map((o) => ({ ...view(o), email: o.email, providerRef: o.provider_ref })) }));
  app.post('/api/admin/orders/:id/mark-paid', requireAdmin, async (req, res) => {
    const o = q.get.get(String(req.params.id)); if (!o) return res.status(404).json({ error: 'not_found' });
    await markPaid(o); res.json({ order: view(q.get.get(o.id)) });
  });
  app.post('/api/admin/orders/:id/cancel', requireAdmin, (req, res) => {
    const o = q.get.get(String(req.params.id)); if (!o) return res.status(404).json({ error: 'not_found' });
    if (o.status !== 'paid') q.setStatus.run('cancelled', o.id);
    res.json({ order: view(q.get.get(o.id)) });
  });
}
