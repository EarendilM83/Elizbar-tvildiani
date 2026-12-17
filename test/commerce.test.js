import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import Stripe from 'stripe';

Object.assign(process.env, {
  NODE_ENV: 'test',
  ADMIN_EMAILS: 'admin@example.com',
  ADMIN_EMAIL: '',
  BREVO_API_KEY: '',
  STRIPE_SECRET_KEY: '',
  STRIPE_WEBHOOK_SECRET: '',
  PAYPAL_CLIENT_ID: '',
  PAYPAL_CLIENT_SECRET: '',
  USDT_BEP20_ADDRESS: '0x' + '1'.repeat(40),
  MEETING_URL: 'https://meet.example.com/private',
  TELEGRAM_URL: 'https://t.me/private',
  MATERIALS_URL: 'https://drive.google.com/private',
});

const { config } = await import('../server/config.js');
const { orderRoutes, getAccess, getOrders } = await import('../server/orders.js');
const { openDb } = await import('../server/db.js');
const { devOutbox } = await import('../server/email.js');
const { stripeProvider } = await import('../server/payments/stripe.js');
const { sessions, modules } = await import('../server/catalog.js');

async function fixture(t) {
  const db = openDb(':memory:');
  for (const name of ['buyer', 'other', 'admin']) {
    db.prepare(
      "INSERT INTO users(email,password_hash,email_verified_at) VALUES (?,'disabled',datetime('now'))"
    ).run(name + '@example.com');
  }
  const app = express();
  app.use('/api/orders', express.json());
  // Separate order permissions from sign-in. Only this test app injects the client's identity.
  app.use((req, _res, next) => {
    req.user = db.prepare('SELECT * FROM users WHERE email=?').get(req.get('x-test-user') + '@example.com');
    next();
  });
  orderRoutes(app, db);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const localFetch = globalThis.fetch;
  async function request(path, user = 'buyer', data, headers = {}) {
    const response = await localFetch(base + '/api/' + path, {
      headers: { 'content-type': 'application/json', 'x-test-user': user, ...headers },
      method: data === undefined ? 'GET' : 'POST',
      body: typeof data === 'string' ? data : JSON.stringify(data),
      redirect: 'manual',
    });
    const body = response.headers.get('content-type')?.includes('json')
      ? await response.json()
      : await response.text();
    return { status: response.status, body, redirect: response.headers.get('location') };
  }
  const checkout = (ids, user = 'buyer', provider = 'usdt_bep20') =>
    request('orders', user, { sessionIds: ids, provider, amount: 0.01, currency: 'EUR' });
  return { db, request, checkout };
}

test('only authenticated accounts, known sessions, distinct selections and enabled providers', async (t) => {
  const { request, checkout } = await fixture(t);
  const ids = [sessions[0].id];
  assert.equal((await checkout(ids, 'anonymous')).status, 401);
  for (const input of [null, 'bad', [], ['missing'], [ids[0], ids[0]]]) {
    assert.equal((await checkout(input)).body.error, 'invalid_selection');
  }
  for (const method of ['stripe', 'paypal', 'other']) {
    assert.equal((await checkout(ids, 'buyer', method)).body.error, 'method_unavailable');
  }
  assert.deepEqual((await request('orders')).body.items, []);
});

test('USDT full module, QR resume, hash deduplication, review, receipt and paid links', async (t) => {
  const { db, request, checkout } = await fixture(t);
  const module = modules[0];
  const ids = module.sessionIds;
  const session = sessions.find((s) => s.id === ids[0]);
  const due = ids.reduce((sum, id) => sum + sessions.find((s) => s.id === id).priceCents, 0);
  const {
    body: { order, crypto },
  } = await checkout(ids);
  assert.deepEqual(order.sessionIds, ids);
  assert.equal(order.productId, module.id);
  assert.equal(order.productName, module.title.en);
  assert.equal(order.amount, due / 100);
  assert.equal(order.currency, 'USD');
  assert.equal(crypto.amount, (due / 100).toFixed(2));
  assert.equal(crypto.address, config.crypto.usdtBep20Address);
  assert.match(crypto.qrDataUrl, /^data:image\/png;base64,/);
  assert.equal((await checkout([...ids].reverse())).body.order.id, order.id);
  const path = 'orders/' + order.id;
  assert.deepEqual((await request(path)).body.crypto, crypto);
  assert.equal((await request(path, 'other')).status, 404);
  const approve = 'admin/' + path + '/mark-paid';
  assert.equal((await request(approve, 'admin', {})).status, 409);
  assert.equal((await request(path + '/crypto-tx', 'buyer', { txHash: 'bad' })).status, 400);
  const txHash = '0x' + 'a'.repeat(64);
  assert.equal((await request(path + '/crypto-tx', 'other', { txHash })).status, 404);
  assert.equal(
    (await request(path + '/crypto-tx', 'buyer', { txHash })).body.order.status,
    'awaiting_confirmation'
  );
  assert.equal((await checkout([ids[0]])).body.error, 'awaiting_confirmation');
  assert.equal((await request(path)).body.crypto, null);
  const {
    body: { order: other },
  } = await checkout([ids[0]], 'other');
  assert.equal(
    (await request('orders/' + other.id + '/crypto-tx', 'other', { txHash: txHash.toUpperCase() })).body.error,
    'duplicate_tx'
  );
  assert.equal((await request(approve, 'buyer', {})).status, 403);
  assert.equal((await request('admin/orders', 'admin')).body.items[0].providerRef, txHash);
  assert.deepEqual(getAccess(db, 1), []);
  assert.equal((await request('access/' + ids[0] + '/calendar.ics')).status, 404);
  assert.equal((await request(approve, 'admin', {})).body.order.status, 'paid');
  assert.equal((await request(approve, 'admin', {})).status, 409);
  assert.equal((await checkout([ids[0]])).body.error, 'already_enrolled');
  assert.equal(devOutbox.filter((msg) => msg.to === 'buyer@example.com' && msg.text.includes(order.id)).length, 1);

  const release = Date.parse(session.startsAt) + session.durationMin * 60000 + 48 * 3600000;
  const now = t.mock.method(Date, 'now', () => release - 1);
  const access = getAccess(db, 1, 'ka');
  assert.equal(access.length, ids.length);
  const link = access.find((a) => a.id === ids[0]);
  assert.equal(link.materialsUrl, null);
  assert.equal(link.telegramUrl, process.env.TELEGRAM_URL);
  assert.equal(link.meetingUrl, process.env.MEETING_URL);
  assert.match(link.google, /^https:\/\/calendar.google.com/);
  assert.deepEqual(getAccess(db, 2), []);
  now.mock.mockImplementation(() => release);
  assert.equal(getAccess(db, 1).find((a) => a.id === ids[0]).materialsUrl, process.env.MATERIALS_URL);
  now.mock.restore();
  const calendar = await request(link.ics.slice('/api/'.length));
  assert.equal(calendar.status, 200);
  assert.match(calendar.body, /BEGIN:VEVENT/);
  assert.ok(calendar.body.replace(/\r\n /g, '').includes(session.title.ka));
  assert.ok(calendar.body.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.equal((await request(link.ics.slice('/api/'.length), 'other')).status, 404);
});

test('declined USDT transfer never grants access and can be retried', async (t) => {
  const { db, request, checkout } = await fixture(t);
  const ids = [sessions[0].id, sessions[1].id];
  const {
    body: { order },
  } = await checkout(ids);
  const path = 'orders/' + order.id;
  await request(path + '/crypto-tx', 'buyer', { txHash: '0x' + 'b'.repeat(64) });
  assert.equal((await request('admin/' + path + '/cancel', 'admin', {})).body.order.status, 'cancelled');
  assert.equal((await request('admin/' + path + '/mark-paid', 'admin', {})).status, 409);
  assert.deepEqual(getAccess(db, 1), []);
  assert.notEqual((await checkout(ids)).body.order.id, order.id);
});

test('Stripe requires signed events matching checkout, order, amount and currency', async (t) => {
  const { db, request, checkout } = await fixture(t);
  const prior = config.stripe;
  config.stripe = { secretKey: 'sk_test_offline', webhookSecret: 'whsec_offline' };
  t.after(() => {
    config.stripe = prior;
  });
  t.mock.method(stripeProvider, 'start', async () => ({
    providerRef: 'cs_test_1',
    redirectUrl: 'https://example.com/pay',
  }));
  const {
    body: { order },
  } = await checkout([sessions[0].id], 'buyer', 'stripe');
  const stripe = new Stripe(config.stripe.secretKey);
  const session = {
    id: 'cs_test_1',
    mode: 'payment',
    livemode: false,
    payment_status: 'paid',
    metadata: { orderId: order.id },
    amount_total: Math.round(order.amount * 100),
    currency: 'usd',
  };
  function webhook(changes, secret = config.stripe.webhookSecret) {
    const payload = JSON.stringify({
      type: 'checkout.session.completed',
      data: { object: { ...session, ...changes } },
    });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
    return request('webhooks/stripe', 'anonymous', payload, { 'stripe-signature': signature });
  }
  assert.equal((await webhook({}, 'wrong')).status, 400);
  for (const change of [
    { amount_total: 1 },
    { currency: 'eur' },
    { id: 'other' },
    { livemode: true },
    { payment_status: 'unpaid' },
  ]) {
    assert.equal((await webhook(change)).status, 200);
    assert.equal(getOrders(db, 1)[0].status, 'pending');
  }
  assert.equal((await webhook({})).status, 200);
  assert.equal((await webhook({})).status, 200);
  assert.equal(getOrders(db, 1)[0].status, 'paid');
  assert.equal(devOutbox.filter((msg) => msg.to === 'buyer@example.com' && msg.text.includes(order.id)).length, 1);
});

test('PayPal verifies provider order, amount and callback token before enrollment', async (t) => {
  const { db, request, checkout } = await fixture(t);
  const prior = config.paypal;
  config.paypal = { clientId: 'test', clientSecret: 'test', apiBase: 'https://paypal.example.com' };
  process.env.PAYPAL_WEBHOOK_ID = 'offline';
  t.after(() => {
    config.paypal = prior;
    delete process.env.PAYPAL_WEBHOOK_ID;
  });
  let unit,
    correct = false,
    captures = 0;
  const event = '{ "event_type": "CHECKOUT.ORDER.APPROVED", "resource": { "id": "ORDER1" } }';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/token')) return Response.json({ access_token: 'offline' });
    if (url.endsWith('/orders')) {
      unit = JSON.parse(options.body).purchase_units[0];
      return Response.json({
        id: 'ORDER1',
        links: [{ rel: 'payer-action', href: 'https://paypal.example.com/checkout' }],
      });
    }
    if (url.endsWith('verify-webhook-signature')) {
      assert.ok(options.body.includes(event));
      const ok = JSON.parse(options.body).transmission_sig === 'verified';
      return Response.json({ verification_status: ok ? 'SUCCESS' : 'FAILURE' });
    }
    if (url.endsWith('/capture')) {
      captures++;
      assert.equal(options.headers['PayPal-Request-Id'], 'capture-' + unit.reference_id);
    }
    const capture = { status: 'COMPLETED', amount: correct ? unit.amount : { ...unit.amount, value: '0.01' } };
    return Response.json({
      id: 'ORDER1',
      status: 'COMPLETED',
      purchase_units: [{ ...unit, payments: { captures: [capture] } }],
    });
  });
  const {
    body: { order, redirectUrl },
  } = await checkout([sessions[0].id], 'buyer', 'paypal');
  assert.equal(redirectUrl, 'https://paypal.example.com/checkout');
  assert.equal((await request('orders/' + order.id)).body.redirectUrl, redirectUrl);
  const path = 'paypal/return?order=' + order.id + '&token=';
  assert.equal((await request(path + 'wrong')).redirect, '/account/history');
  assert.equal((await request(path + 'ORDER1', 'other')).redirect, '/account/history');
  assert.equal(captures, 0);
  assert.equal((await request(path + 'ORDER1')).redirect, '/success?order=' + order.id);
  assert.equal(getOrders(db, 1)[0].status, 'pending');
  assert.equal((await request('orders/' + order.id)).body.redirectUrl, null);
  assert.equal((await checkout([sessions[0].id])).body.error, 'awaiting_confirmation');
  assert.deepEqual(getAccess(db, 1), []);
  correct = true;
  const webhook = (sig) =>
    request('webhooks/paypal', 'anonymous', event, {
      'paypal-transmission-id': 'id',
      'paypal-transmission-time': 'time',
      'paypal-auth-algo': 'algo',
      'paypal-cert-url': 'https://example.com/',
      'paypal-transmission-sig': sig,
    });
  assert.equal((await webhook('bad')).status, 400);
  assert.equal(captures, 1);
  assert.equal((await webhook('verified')).status, 200);
  assert.equal(captures, 1, 'browser and webhook do not race a second capture');
  db.exec("UPDATE checkout_details SET capture_started_at=datetime('now','-2 minutes')");
  assert.equal((await webhook('verified')).status, 200);
  assert.equal((await webhook('verified')).status, 200);
  assert.equal(captures, 2);
  assert.equal(getOrders(db, 1)[0].status, 'paid');
});

test('receipt language and USDT recipient are fixed when checkout starts', async (t) => {
  const { request } = await fixture(t);
  const wallet = config.crypto.usdtBep20Address;
  t.after(() => {
    config.crypto.usdtBep20Address = wallet;
  });
  const session = sessions[0];
  const {
    body: { order },
  } = await request('orders', 'buyer', { sessionIds: [session.id], provider: 'usdt_bep20', lang: 'ka' });
  const path = 'orders/' + order.id;
  assert.equal(order.productName, session.title.ka);
  config.crypto.usdtBep20Address = '0x' + '2'.repeat(40);
  assert.equal((await request(path)).body.crypto.address, wallet);
  await request(path + '/crypto-tx', 'buyer', { txHash: '0x' + 'c'.repeat(64) });
  assert.equal((await request('admin/orders', 'admin')).body.items[0].walletAddress, wallet);
  await request('admin/' + path + '/mark-paid', 'admin', {});
  const receipt = devOutbox.find((msg) => msg.to === 'buyer@example.com' && msg.text.includes(order.id));
  assert.ok(receipt.text.includes(session.title.ka));
  assert.match(receipt.subject, /[ა-ჰ]/);
});

test('overlapping checkout closes Stripe first and refuses a late payment race', async (t) => {
  const { db, checkout } = await fixture(t);
  const prior = config.stripe;
  config.stripe = { secretKey: 'sk_test_offline', webhookSecret: 'whsec_offline' };
  t.after(() => {
    config.stripe = prior;
  });
  const starts = t.mock.method(stripeProvider, 'start', async (order) => ({
    providerRef: order.id,
    redirectUrl: 'https://example.com/pay',
  }));
  let status = 'unknown';
  t.mock.method(stripeProvider, 'close', async () => status);
  const ids = [sessions[0].id, sessions[1].id];
  const a = (await checkout(ids, 'buyer', 'stripe')).body.order;
  assert.equal((await checkout(ids, 'buyer', 'stripe')).body.order.id, a.id);
  assert.equal(starts.mock.callCount(), 1);
  assert.equal((await checkout([ids[0]])).body.error, 'awaiting_confirmation');
  status = 'expired';
  const b = (await checkout([ids[0]], 'buyer', 'stripe')).body.order;
  assert.equal(getOrders(db, 1).find((o) => o.id === a.id).status, 'cancelled');
  status = 'paid';
  assert.equal((await checkout(ids)).body.error, 'already_enrolled');
  assert.equal(getOrders(db, 1).find((o) => o.id === b.id).status, 'paid');
  assert.deepEqual(
    getAccess(db, 1).map((s) => s.id),
    [ids[0]]
  );
});

test('a superseded PayPal approval cannot be captured later', async (t) => {
  const { db, request, checkout } = await fixture(t);
  const { paypalProvider } = await import('../server/payments/paypal.js');
  t.mock.method(paypalProvider, 'enabled', () => true);
  t.mock.method(paypalProvider, 'start', async () => ({
    providerRef: 'OLD',
    redirectUrl: 'https://example.com/pay',
  }));
  const captures = t.mock.method(paypalProvider, 'capture', async () => true);
  const ids = [sessions[0].id];
  const a = (await checkout(ids, 'buyer', 'paypal')).body.order;
  const b = await checkout(ids);
  assert.equal(b.status, 201);
  await request('paypal/return?order=' + a.id + '&token=OLD');
  assert.equal(captures.mock.callCount(), 0);
  assert.equal(getOrders(db, 1).find((o) => o.id === a.id).status, 'cancelled');
  assert.deepEqual(getAccess(db, 1), []);
});

test('test credentials cannot authorize production purchases', async (t) => {
  const prior = { stripe: config.stripe, paypal: config.paypal, production: config.production };
  t.after(() => Object.assign(config, prior));
  config.production = true;
  config.stripe = { secretKey: 'sk_test_offline', webhookSecret: 'whsec_offline' };
  config.paypal = { clientId: 'test', clientSecret: 'test', apiBase: 'https://api-m.sandbox.paypal.com' };
  const { request } = await fixture(t);
  const methods = (await request('payments/methods')).body.methods;
  assert.deepEqual(
    methods.filter((m) => m.enabled).map((m) => m.id),
    ['usdt_bep20']
  );
});

test('definitive PayPal decline allows a new checkout, while an unverified capture does not', async (t) => {
  const { db, request, checkout } = await fixture(t);
  const prior = config.paypal;
  config.paypal = { clientId: 'test', clientSecret: 'test', apiBase: 'https://paypal.example.com' };
  t.after(() => {
    config.paypal = prior;
  });
  let issue = 'INSTRUMENT_DECLINED';
  let counter = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/token')) return Response.json({ access_token: 'offline' });
    if (url.endsWith('/orders'))
      return Response.json({
        id: String(++counter),
        links: [{ rel: 'approve', href: 'https://paypal.example.com/' }],
      });
    if (url.endsWith('/capture')) return Response.json({ details: [{ issue }] }, { status: 422 });
    return Response.json({ status: 'COMPLETED', id: 'other' });
  });
  const ids = [sessions[0].id];
  const first = (await checkout(ids, 'buyer', 'paypal')).body.order;
  await request('paypal/return?order=' + first.id + '&token=1');
  assert.equal(getOrders(db, 1)[0].status, 'failed');
  issue = 'ORDER_ALREADY_CAPTURED';
  const second = (await checkout(ids, 'buyer', 'paypal')).body.order;
  assert.notEqual(first.id, second.id);
  await request('paypal/return?order=' + second.id + '&token=2');
  assert.equal(getOrders(db, 1)[0].status, 'pending');
  assert.equal((await checkout(ids)).body.error, 'awaiting_confirmation');
  assert.deepEqual(getAccess(db, 1), []);
});
