import { randomBytes } from 'node:crypto';
import express from 'express';
import { config } from './config.js';
import { sessions, modules, byId, anySession } from './catalog.js';
import { getForm, saveAnswers } from './content/forms.js';
import { collectAnswers } from './content/fields.js';
import { getProvider, listMethods } from './payments/index.js';
import { stripeProvider } from './payments/stripe.js';
import { paypalProvider } from './payments/paypal.js';
import { cryptoProvider, TX_HASH_RE } from './payments/crypto.js';
import { requireUser, requireAdmin } from './auth.js';
import { sendEmail, emails } from './email.js';
import { eventFor, ics, googleLink } from './calendar.js';

const language = (lang) => (lang === 'ka' ? 'ka' : 'en');
const asyncRoute = (fn) => (req, res, next) => fn(req, res).catch(next);
const fail = (res, status, error) => res.status(status).json({ error });

const withSelection = `SELECT o.*, c.lang, c.url, c.wallet_address AS walletAddress, c.capture_started_at, (
  SELECT json_group_array(session_id ORDER BY rowid) FROM order_sessions WHERE order_id = o.id
) AS selection`;
const fromOrders = 'FROM orders o LEFT JOIN checkout_details c ON c.order_id=o.id';

function view(o) {
  return {
    id: o.id,
    productId: o.product_id,
    productName: o.product_name,
    sessionIds: JSON.parse(o.selection),
    amount: o.amount_cents / 100,
    currency: o.currency,
    provider: o.provider,
    status: o.status,
    createdAt: o.created_at,
    paidAt: o.paid_at,
  };
}

export function getOrders(db, userId) {
  return db
    .prepare(`${withSelection} ${fromOrders} WHERE o.user_id = ? ORDER BY o.rowid DESC`)
    .all(userId)
    .map(view);
}

export function getAdminOrders(db) {
  return db
    .prepare(
      `${withSelection}, u.email, u.name ${fromOrders} JOIN users u ON u.id = o.user_id
    ORDER BY (o.status = 'awaiting_confirmation') DESC, o.rowid DESC LIMIT 500`
    )
    .all()
    .map((o) => ({
      ...view(o), userId: o.user_id, email: o.email, name: o.name, providerRef: o.provider_ref, walletAddress: o.walletAddress,
    }));
}

// Keep paid links out of the public catalog. Session overrides module, then general.
// A link saved in the back office takes priority over the server setting of the same scope.
const linkFields = { MEETING_URL: 'meeting', TELEGRAM_URL: 'telegram', MATERIALS_URL: 'materials' };
export function privateLink(db, key, session) {
  const saved = db.prepare('SELECT * FROM webinar_links WHERE id = ?');
  for (const slug of session ? [session.id, session.moduleId, ''] : ['']) {
    if (slug == null) continue;
    const envKey = slug ? key + '_' + slug.toUpperCase().replace(/[^A-Z0-9]/g, '_') : key;
    const value = saved.get(slug || '*')?.[linkFields[key]] || process.env[envKey]?.trim();
    if (!value) continue;
    if (!URL.canParse(value) || new URL(value).protocol !== 'https:') return null;
    return value;
  }
  return null;
}

export function getAccess(db, userId, lang = 'en') {
  const owned = db
    .prepare(
      `SELECT DISTINCT i.session_id FROM orders o JOIN order_sessions i ON i.order_id=o.id
    WHERE o.user_id=? AND o.status='paid'`
    )
    .all(userId);
  return owned
    .map((row) => anySession(row.session_id))
    .filter(Boolean)
    .map((session) => {
      const meetingUrl = privateLink(db, 'MEETING_URL', session);
      const event = eventFor(session, config.baseUrl, meetingUrl, language(lang));
      return {
        id: session.id,
        meetingUrl,
        telegramUrl: privateLink(db, 'TELEGRAM_URL', session),
        materialsUrl:
          Date.now() >= event.end.getTime() + 48 * 3600e3 ? privateLink(db, 'MATERIALS_URL', session) : null,
        google: googleLink(event),
        ics: `/api/access/${session.id}/calendar.ics?lang=${language(lang)}`,
      };
    });
}

function selection(ids, lang) {
  if (!Array.isArray(ids) || !ids.length || ids.length > sessions.length || new Set(ids).size !== ids.length)
    return null;
  const items = ids.map(byId);
  if (items.some((s) => !s || !Number.isSafeInteger(s.priceCents) || s.priceCents <= 0)) return null;
  const total = items.reduce((amount, s) => amount + s.priceCents, 0);
  if (!Number.isSafeInteger(total)) return null;
  const full = modules.find(
    (m) => m.sessionIds.length === ids.length && m.sessionIds.every((id) => ids.includes(id))
  );
  const productId = full?.id ?? (items.length === 1 ? items[0].id : 'selection');
  const name = full ? full.title[lang] : items.map((s) => s.title[lang]).join(' · ');
  return { productId, name, total, items };
}

export function orderRoutes(app, db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS order_sessions (
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK(price_cents > 0),
      PRIMARY KEY (order_id, session_id)
    );
    CREATE INDEX IF NOT EXISTS orders_provider_ref ON orders(provider, provider_ref);
    CREATE TABLE IF NOT EXISTS checkout_details (
      order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
      lang TEXT NOT NULL,
      wallet_address TEXT,
      url TEXT,
      capture_started_at TEXT
    );
  `);
  const q = {
    get: db.prepare(`${withSelection} ${fromOrders} WHERE o.id=?`),
    insert: db.prepare(
      `INSERT INTO orders (id,user_id,product_id,product_name,amount_cents,currency,provider) VALUES (?,?,?,?,?,'USD',?)`
    ),
    insertSession: db.prepare('INSERT INTO order_sessions(order_id,session_id,price_cents) VALUES (?,?,?)'),
    setRef: db.prepare('UPDATE orders SET provider_ref=? WHERE id=?'),
    details: db.prepare('INSERT INTO checkout_details(order_id,lang,wallet_address) VALUES (?,?,?)'),
    redirect: db.prepare('UPDATE checkout_details SET url=? WHERE order_id=?'),
    pending: db.prepare(`${withSelection} ${fromOrders}
      WHERE o.user_id=? AND o.provider=? AND o.amount_cents=? AND o.status='pending'
      AND o.created_at>datetime('now','-30 minutes') ORDER BY o.rowid DESC`),
    hosted: db.prepare(`${withSelection} ${fromOrders}
      WHERE o.user_id=? AND o.provider IN ('stripe','paypal') AND o.status='pending'
      AND o.id IN (SELECT order_id FROM order_sessions WHERE session_id IN (SELECT value FROM json_each(?)))`),
    supersede: db.prepare(`UPDATE orders SET status='cancelled' WHERE id=? AND status='pending'
      AND NOT EXISTS (SELECT 1 FROM checkout_details WHERE order_id=orders.id AND capture_started_at IS NOT NULL)`),
    capture: db.prepare(`UPDATE checkout_details SET capture_started_at=datetime('now')
      WHERE order_id=? AND (capture_started_at IS NULL OR capture_started_at<datetime('now','-1 minute'))
      AND EXISTS (SELECT 1 FROM orders WHERE id=order_id AND status='pending')`),
    stale: db.prepare(`UPDATE orders SET status='failed'
      WHERE user_id=? AND provider IN ('stripe','paypal') AND status='pending'
      AND provider_ref IS NULL AND created_at<datetime('now','-2 minutes')`),
    rate: db.prepare(
      `SELECT count(*) AS count FROM orders WHERE user_id=? AND created_at>datetime('now','-5 minutes')`
    ),
    conflict: db.prepare(`SELECT status FROM orders o JOIN order_sessions i ON i.order_id=o.id
      WHERE o.user_id=? AND i.session_id IN (SELECT value FROM json_each(?)) AND o.status IN ('paid','awaiting_confirmation') LIMIT 1`),
    paid: db.prepare(`UPDATE orders SET status='paid', paid_at=datetime('now') WHERE id=? AND status=?`),
    failed: db.prepare(`UPDATE orders SET status='failed' WHERE id=? AND status='pending'`),
    cancel: db.prepare(`UPDATE orders SET status='cancelled' WHERE id=? AND status='awaiting_confirmation'`),
    tx: db.prepare(`UPDATE orders SET provider_ref=?, status='awaiting_confirmation'
      WHERE id=? AND status='pending' AND NOT EXISTS (
        SELECT 1 FROM orders WHERE provider='usdt_bep20' AND lower(provider_ref)=? AND status<>'cancelled'
      )`),
    paypal: db.prepare(`SELECT id FROM orders WHERE provider='paypal' AND provider_ref=?`),
    user: db.prepare('SELECT * FROM users WHERE id=?'),
  };

  function own(req, res) {
    const o = q.get.get(req.params.id);
    if (o && o.user_id === req.user.id) return o;
    fail(res, 404, 'not_found');
  }

  function conflict(userId, ids) {
    const row = q.conflict.get(userId, JSON.stringify(ids));
    return row?.status === 'paid' ? 'already_enrolled' : row?.status;
  }

  // All completion paths converge on the same conditional update. A replayed
  // webhook or browser return can neither grant access twice nor send two receipts.
  async function markPaid(order) {
    const expected = order.provider === cryptoProvider.id ? 'awaiting_confirmation' : 'pending';
    if (!q.paid.run(order.id, expected).changes) return;
    const fresh = q.get.get(order.id);
    const user = q.user.get(order.user_id);
    try {
      await sendEmail({ to: user.email, name: user.name, ...emails.receipt(fresh, fresh.lang || user.lang, user.name) });
    } catch (err) {
      console.error('[receipt]', err.message);
    }
  }

  // Hold a PayPal order through an ambiguous capture. The webhook and browser
  // callback can arrive together. Retries use the same PayPal idempotency key.
  async function capturePayPal(order) {
    if (!paypalProvider.enabled() || !order.lang || !q.capture.run(order.id).changes) return;
    try {
      if (await paypalProvider.capture(order)) await markPaid(order);
    } catch (err) {
      if (err.declined) q.failed.run(order.id);
      else throw err;
    }
  }

  // A prior hosted checkout must be unpayable before we issue a new one.
  // PayPal approval alone cannot charge the user. Stripe must explicitly expire.
  async function closeHosted(userId, ids) {
    for (const previous of q.hosted.all(userId, JSON.stringify(ids))) {
      if (!previous.provider_ref) return 'too_many_tries';
      if (previous.capture_started_at || previous.provider === 'stripe') {
        const provider = getProvider(previous.provider);
        if (!provider.enabled()) return 'provider_error';
        let status;
        try {
          status =
            provider === stripeProvider
              ? await provider.close(previous)
              : (await provider.check(previous))
                ? 'paid'
                : 'unknown';
        } catch {
          return 'provider_error';
        }
        if (status === 'paid') {
          await markPaid(previous);
          return 'already_enrolled';
        }
        if (status !== 'expired') return 'awaiting_confirmation';
      }
      if (!q.supersede.run(previous.id).changes) return 'too_many_tries';
    }
  }

  app.get('/api/payments/methods', (_req, res) => res.json({ methods: listMethods() }));
  app.get('/api/orders', requireUser, (req, res) => res.json({ items: getOrders(db, req.user.id) }));

  app.post(
    '/api/orders',
    requireUser,
    asyncRoute(async (req, res) => {
      const { sessionIds, provider: method } = req.body || {};
      const lang = language(req.body?.lang ?? req.lang ?? req.user.lang);
      const cart = selection(sessionIds, lang);
      if (!cart) return fail(res, 400, 'invalid_selection');
      const details = collectAnswers(getForm(db, 'checkout').fields, req.body?.answers, lang);
      if (details.error) return res.status(400).json({ error: 'invalid_field', ...details.error });
      const provider = getProvider(method);
      if (!provider?.enabled()) return fail(res, 503, 'method_unavailable');
      const userId = req.user.id;
      const reason = conflict(userId, sessionIds);
      if (reason) return fail(res, 409, reason);

      // Recover an interrupted start where no provider redirect reached the buyer.
      q.stale.run(userId);
      // Reuse an active checkout on a double click or a page refresh.
      const active = q.pending.all(userId, method, cart.total).find((row) => {
        const prior = JSON.parse(row.selection);
        return prior.length === sessionIds.length && prior.every((id) => sessionIds.includes(id));
      });
      if (!active || provider === cryptoProvider) {
        const denied = await closeHosted(userId, sessionIds);
        if (denied) return fail(res, denied === 'provider_error' ? 502 : 409, denied);
      }
      if (active) {
        if (active.capture_started_at) return fail(res, 409, 'awaiting_confirmation');
        if (provider !== cryptoProvider && !active.url) return fail(res, 409, 'too_many_tries');
        const crypto = provider === cryptoProvider ? (await provider.start(active)).crypto : null;
        saveAnswers(db, 'order', active.id, details.answers);
        return res.json({ order: view(active), redirectUrl: active.url, crypto });
      }
      if (q.rate.get(userId).count >= 20) return fail(res, 429, 'too_many_tries');

      const id = 'ord_' + randomBytes(12).toString('base64url');
      db.exec('BEGIN IMMEDIATE');
      try {
        // Recheck under a write lock after awaiting the previous provider.
        const blocked = conflict(userId, sessionIds);
        if (blocked || q.hosted.get(userId, JSON.stringify(sessionIds))) {
          db.exec('ROLLBACK');
          return fail(res, 409, blocked || 'too_many_tries');
        }
        q.insert.run(id, userId, cart.productId, cart.name, cart.total, provider.id);
        q.details.run(id, lang, provider === cryptoProvider ? config.crypto.usdtBep20Address : null);
        for (const session of cart.items) q.insertSession.run(id, session.id, session.priceCents);
        saveAnswers(db, 'order', id, details.answers);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      try {
        const result = await provider.start({ ...q.get.get(id), email: req.user.email, lang, items: cart.items });
        if (result.providerRef) q.setRef.run(result.providerRef, id);
        if (result.redirectUrl) q.redirect.run(result.redirectUrl, id);
        res
          .status(201)
          .json({
            order: view(q.get.get(id)),
            redirectUrl: result.redirectUrl || null,
            crypto: result.crypto || null,
          });
      } catch (err) {
        q.failed.run(id);
        console.error(`[order ${provider.id}]`, err.message);
        fail(res, 502, 'provider_error');
      }
    })
  );

  app.get(
    '/api/orders/:id',
    requireUser,
    asyncRoute(async (req, res) => {
      let o = own(req, res);
      if (!o) return;
      const provider = getProvider(o.provider);
      let crypto = null;
      if (o.status === 'pending' && provider?.enabled()) {
        if (provider === cryptoProvider) {
          if (
            o.walletAddress &&
            !q.hosted.get(o.user_id, o.selection) &&
            !conflict(o.user_id, JSON.parse(o.selection))
          ) {
            crypto = (await provider.start(o)).crypto;
          }
        } else if (o.provider_ref) {
          try {
            if (await provider.check(o)) await markPaid(o);
          } catch (err) {
            console.error('[payment check]', err.message);
          }
          o = q.get.get(o.id);
        }
      }
      const recent = Date.parse(o.created_at.replace(' ', 'T') + 'Z') > Date.now() - 30 * 60000;
      const redirectUrl =
        recent &&
        o.status === 'pending' &&
        !o.capture_started_at &&
        provider?.enabled() &&
        !conflict(o.user_id, JSON.parse(o.selection))
          ? o.url
          : null;
      res.json({ order: view(o), crypto, redirectUrl });
    })
  );

  app.post(
    '/api/orders/:id/crypto-tx',
    requireUser,
    asyncRoute(async (req, res) => {
      const o = own(req, res);
      if (!o) return;
      if (o.provider !== cryptoProvider.id || o.status !== 'pending' || !o.walletAddress)
        return fail(res, 409, 'not_allowed');
      const tx = String(req.body?.txHash || '')
        .trim()
        .toLowerCase();
      if (!TX_HASH_RE.test(tx) || /^0x0+$/.test(tx)) return fail(res, 400, 'invalid_tx');
      const denied = await closeHosted(o.user_id, JSON.parse(o.selection));
      if (denied) return fail(res, denied === 'provider_error' ? 502 : 409, denied);
      const reason = conflict(o.user_id, JSON.parse(o.selection));
      if (reason) return fail(res, 409, reason);
      if (!q.tx.run(tx, o.id, tx).changes) return fail(res, 409, 'duplicate_tx');
      const reported = q.get.get(o.id);
      const admins = new Set([config.brevo.adminEmail, ...config.adminEmails].filter(Boolean));
      for (const to of admins) {
        try {
          await sendEmail({ to, ...emails.cryptoReported(reported, req.user) });
        } catch (err) {
          console.error('[crypto notification]', err.message);
        }
      }
      res.json({ order: view(reported) });
    })
  );

  app.get('/api/access/:id/calendar.ics', requireUser, (req, res) => {
    const lang = language(req.query.lang);
    const entry = getAccess(db, req.user.id, lang).find((s) => s.id === req.params.id);
    if (!entry) return fail(res, 404, 'not_found');
    const event = eventFor(anySession(entry.id), config.baseUrl, entry.meetingUrl, lang);
    res
      .set('Cache-Control', 'private, no-store')
      .attachment(entry.id + '.ics')
      .type('text/calendar')
      .send(ics(event));
  });

  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    asyncRoute(async (req, res) => {
      if (!stripeProvider.enabled() || !config.stripe.webhookSecret) return res.sendStatus(503);
      let session;
      try {
        session = stripeProvider.parseWebhook(req.body, req.get('stripe-signature'));
      } catch {
        return res.sendStatus(400);
      }
      if (session?.metadata?.orderId) {
        const order = q.get.get(session.metadata.orderId);
        if (order?.provider === stripeProvider.id && stripeProvider.matches(order, session)) await markPaid(order);
      }
      res.json({ received: true });
    })
  );

  app.get(
    '/api/paypal/return',
    requireUser,
    asyncRoute(async (req, res) => {
      const o = q.get.get(String(req.query.order || ''));
      if (
        !o ||
        o.user_id !== req.user.id ||
        o.provider !== 'paypal' ||
        !o.provider_ref ||
        req.query.token !== o.provider_ref
      ) {
        return res.redirect('/account/history');
      }
      try {
        if (o.status === 'pending') await capturePayPal(o);
      } catch (err) {
        console.error('[paypal capture]', err.message);
      }
      res.redirect(`/success?order=${o.id}`);
    })
  );

  app.post(
    '/api/webhooks/paypal',
    express.raw({ type: 'application/json' }),
    asyncRoute(async (req, res) => {
      if (!paypalProvider.enabled() || !process.env.PAYPAL_WEBHOOK_ID) return res.sendStatus(503);
      const event = await paypalProvider.verifyWebhook(req);
      if (!event) return res.sendStatus(400);
      const approved = event.event_type === 'CHECKOUT.ORDER.APPROVED';
      const captured = event.event_type === 'PAYMENT.CAPTURE.COMPLETED';
      const ref = approved ? event.resource?.id : event.resource?.supplementary_data?.related_ids?.order_id;
      if ((approved || captured) && ref) {
        const match = q.paypal.get(ref);
        const order = match && q.get.get(match.id);
        if (order?.status === 'pending') {
          if (approved) await capturePayPal(order);
          else if (await paypalProvider.check(order)) await markPaid(order);
        }
      }
      res.json({ received: true });
    })
  );

  app.get('/api/admin/orders', requireAdmin, (_req, res) => res.json({ items: getAdminOrders(db) }));
  for (const action of ['mark-paid', 'cancel']) {
    app.post(
      '/api/admin/orders/:id/' + action,
      requireAdmin,
      asyncRoute(async (req, res) => {
        const o = q.get.get(req.params.id);
        if (!o) return fail(res, 404, 'not_found');
        if (
          o.provider !== cryptoProvider.id ||
          o.status !== 'awaiting_confirmation' ||
          !o.walletAddress ||
          !TX_HASH_RE.test(o.provider_ref) ||
          o.selection === '[]'
        ) {
          return fail(res, 409, 'not_allowed');
        }
        if (action === 'mark-paid') await markPaid(o);
        else q.cancel.run(o.id);
        res.json({ order: view(q.get.get(o.id)) });
      })
    );
  }
}
