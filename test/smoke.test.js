// End-to-end checks of the API with an in-memory database and no outside services.
process.env.NODE_ENV = 'test';
process.env.ADMIN_EMAILS = 'admin@example.com';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const { createApp } = await import('../server/index.js');
const { openDb } = await import('../server/db.js');
const { devOutbox } = await import('../server/email.js');

let server, base;
before(async () => {
  server = createApp({ db: openDb(':memory:') }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

function client() {
  let cookie = '';
  return async (path, { method = 'GET', body } = {}) => {
    const r = await fetch(base + path, { method, redirect: 'manual', headers: { 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const type = r.headers.get('content-type') || '';
    return { status: r.status, headers: r.headers, data: type.includes('json') ? await r.json() : await r.text() };
  };
}
const linkFrom = (to, re) => { const m = [...devOutbox].reverse().find((e) => e.to === to && re.test(e.text)); return m && re.exec(m.text)[1]; };

async function signedUp(email, password = 'correct horse 1') {
  const c = client();
  const r = await c('/api/auth/signup', { method: 'POST', body: { email, name: 'Test', password, newsletter: true } });
  assert.equal(r.status, 201);
  const token = linkFrom(email, /verify\?token=([\w-]+)/);
  assert.ok(token, 'verification email sent');
  const v = await c(`/api/auth/verify?token=${token}`);
  assert.equal(v.status, 302);
  assert.match(v.headers.get('location'), /verified=1/);
  return c;
}

test('sign up, confirm email, sign in, sign out', async () => {
  const c = client();
  assert.equal((await c('/api/auth/signup', { method: 'POST', body: { email: 'bad', password: 'x' } })).status, 400);
  assert.equal((await c('/api/auth/signup', { method: 'POST', body: { email: 'a@example.com', password: 'short' } })).status, 400);
  const s = await c('/api/auth/signup', { method: 'POST', body: { email: 'a@example.com', name: 'Ana', password: 'longenough1' } });
  assert.equal(s.status, 201); assert.equal(s.data.needsVerification, true);
  assert.equal((await c('/api/auth/signup', { method: 'POST', body: { email: 'A@example.com', password: 'longenough1' } })).status, 409);
  assert.equal((await c('/api/auth/signin', { method: 'POST', body: { email: 'a@example.com', password: 'longenough1' } })).status, 403, 'unverified blocked');
  const token = linkFrom('a@example.com', /verify\?token=([\w-]+)/);
  await c(`/api/auth/verify?token=${token}`);
  assert.equal((await c('/api/auth/me')).data.user.email, 'a@example.com');
  assert.equal((await c(`/api/auth/verify?token=${token}`)).headers.get('location'), '/signin.html?verified=invalid', 'link works once');
  await c('/api/auth/signout', { method: 'POST' });
  assert.equal((await c('/api/auth/me')).data.user, null);
  assert.equal((await c('/api/auth/signin', { method: 'POST', body: { email: 'a@example.com', password: 'wrong-pass' } })).status, 401);
  const ok = await c('/api/auth/signin', { method: 'POST', body: { email: 'a@example.com', password: 'longenough1' } });
  assert.equal(ok.status, 200); assert.equal(ok.data.user.isAdmin, false);
});

test('forgot and reset password', async () => {
  const c = await signedUp('reset@example.com');
  const other = client();
  assert.equal((await other('/api/auth/forgot', { method: 'POST', body: { email: 'nobody@example.com' } })).status, 200, 'same answer for unknown email');
  await other('/api/auth/forgot', { method: 'POST', body: { email: 'reset@example.com' } });
  const token = linkFrom('reset@example.com', /reset\.html\?token=([\w-]+)/);
  assert.ok(token);
  assert.equal((await other('/api/auth/reset', { method: 'POST', body: { token, password: 'short' } })).status, 400);
  const r = await other('/api/auth/reset', { method: 'POST', body: { token, password: 'brand new pass' } });
  assert.equal(r.status, 200);
  assert.equal((await c('/api/auth/me')).data.user, null, 'old sessions signed out');
  assert.equal((await other('/api/auth/reset', { method: 'POST', body: { token, password: 'again again' } })).status, 400, 'token used once');
  assert.equal((await client()('/api/auth/signin', { method: 'POST', body: { email: 'reset@example.com', password: 'brand new pass' } })).status, 200);
});

test('newsletter subscribe', async () => {
  const c = client();
  assert.equal((await c('/api/newsletter/subscribe', { method: 'POST', body: { email: 'nope' } })).status, 400);
  assert.equal((await c('/api/newsletter/subscribe', { method: 'POST', body: { email: 'reader@example.com', name: 'R' } })).status, 200);
  const admin = await signedUp('admin@example.com');
  const list = (await admin('/api/admin/subscribers')).data.items.map((s) => s.email);
  assert.ok(list.includes('reader@example.com'));
  assert.ok(list.includes('reset@example.com'), 'opt-in at sign-up');
});

test('payment methods, USDT order with QR and tx hash, admin confirms, calendar', async () => {
  const methods = (await client()('/api/payments/methods')).data.methods;
  assert.deepEqual(methods.map((m) => [m.id, m.enabled]), [['bank_card', false], ['stripe', false], ['paypal', false], ['usdt_bep20', true]]);

  const adm = client(); // admin@example.com signed up in the newsletter test
  assert.equal((await adm('/api/auth/signin', { method: 'POST', body: { email: 'admin@example.com', password: 'correct horse 1' } })).data.user.isAdmin, true);
  // Elizbar schedules the masterclass and adds a meeting link and a video block
  const w = (await adm('/api/admin/webinars')).data.items.find((x) => x.slug === 'what-do-i-really-want');
  const upd = await adm(`/api/admin/webinars/${w.id}`, { method: 'PUT', body: { starts_at: '2027-01-20T16:00:00Z', meeting_url: 'https://meet.example.com/abc', blocks: [{ type: 'text', text: 'Hello **there**' }, { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' }] } });
  assert.equal(upd.status, 200);

  const pub = (await client()('/api/content/webinars/what-do-i-really-want')).data.item;
  assert.equal(pub.meeting_url, undefined, 'meeting link hidden from the public');
  assert.equal(pub.blocks[1].embed, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

  const buyer = await signedUp('buyer@example.com');
  assert.equal((await client()('/api/orders', { method: 'POST', body: { productId: pub.productId, provider: 'usdt_bep20' } })).status, 401, 'must sign in');
  assert.equal((await buyer('/api/orders', { method: 'POST', body: { productId: pub.productId, provider: 'stripe' } })).status, 503, 'Stripe off without keys');
  assert.equal((await buyer('/api/orders', { method: 'POST', body: { productId: pub.productId, provider: 'bank_card' } })).status, 503, 'bank card slot off');
  const o = await buyer('/api/orders', { method: 'POST', body: { productId: pub.productId, provider: 'usdt_bep20' } });
  assert.equal(o.status, 201);
  assert.equal(o.data.crypto.demo, true, 'placeholder address is flagged');
  assert.match(o.data.crypto.qr, /^data:image\/png;base64,/);
  assert.equal(o.data.crypto.amount, '25.00');
  const id = o.data.order.id;
  assert.equal((await buyer(`/api/orders/${id}/crypto-tx`, { method: 'POST', body: { txHash: '0x123' } })).status, 400);
  const tx = await buyer(`/api/orders/${id}/crypto-tx`, { method: 'POST', body: { txHash: '0x' + 'a'.repeat(64) } });
  assert.equal(tx.data.order.status, 'awaiting_confirmation');
  assert.equal((await buyer(`/api/orders/${id}/calendar.ics`)).status, 404, 'no calendar before paid');
  assert.equal((await buyer(`/api/admin/orders/${id}/mark-paid`, { method: 'POST' })).status, 403, 'buyer is not admin');
  assert.equal((await adm(`/api/admin/orders/${id}/mark-paid`, { method: 'POST' })).data.order.status, 'paid');
  const mine = (await buyer('/api/orders')).data.items[0];
  assert.equal(mine.webinar.meetingUrl, 'https://meet.example.com/abc');
  assert.match(mine.calendar.google, /calendar\.google\.com/);
  const cal = await buyer(`/api/orders/${id}/calendar.ics`);
  assert.equal(cal.status, 200);
  assert.match(cal.data, /DTSTART:20270120T160000Z/);
  assert.ok(devOutbox.some((e) => e.to === 'buyer@example.com' && /Payment received/.test(e.subject)), 'receipt sent');
});

test('back office: admin only, validation, settings, content', async () => {
  const anon = client();
  assert.equal((await anon('/api/admin/posts')).status, 401);
  const adm = client();
  await adm('/api/auth/signin', { method: 'POST', body: { email: 'admin@example.com', password: 'correct horse 1' } });
  assert.equal((await adm('/api/admin/schema')).status, 200);
  assert.equal((await adm('/api/admin/posts', { method: 'POST', body: { title: 'No slug' } })).status, 400);
  assert.equal((await adm('/api/admin/posts', { method: 'POST', body: { slug: 'first', title: 'First post', published: true, published_at: '2026-12-16T10:00:00Z' } })).status, 201);
  assert.equal((await adm('/api/admin/posts', { method: 'POST', body: { slug: 'first', title: 'Dup' } })).status, 409);
  assert.equal((await anon('/api/content/posts')).data.items[0].slug, 'first');
  assert.equal((await adm('/api/admin/settings', { method: 'PUT', body: { color_accent: 'red' } })).status, 400);
  await adm('/api/admin/settings', { method: 'PUT', body: { color_accent: '#112233', font_heading: 'Inter' } });
  const s = (await anon('/api/content/settings')).data.settings;
  assert.equal(s.color_accent, '#112233'); assert.equal(s.font_heading, 'Inter');
  await adm('/api/admin/banners', { method: 'POST', body: { title: 'Masterclass soon', active: true } });
  assert.equal((await anon('/api/content/banners')).data.items.length, 1);
  assert.equal((await anon('/api/products')).data.items.some((p) => p.id === 'session-60'), true);
});
