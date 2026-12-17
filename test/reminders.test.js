import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

Object.assign(process.env, { NODE_ENV: 'test', BREVO_API_KEY: '', BASE_URL: 'http://localhost:3000' });
const { openDb } = await import('../server/db.js');
const { authRoutes } = await import('../server/auth.js');
const { orderRoutes } = await import('../server/orders.js');
const { newsletterRoutes, unsubscribe } = await import('../server/newsletter.js');
const { runReminders } = await import('../server/reminders.js');
const { sessions } = await import('../server/catalog.js');
const [first, second] = sessions;
const hour = 3600000;
const starts = Date.parse(first.startsAt);

function setup(t) {
  const db = openDb(':memory:');
  const app = express();
  authRoutes(app, db);
  newsletterRoutes(app, db);
  orderRoutes(app, db);
  t.after(() => db.close());
  const insert = (id, { newsletter = true, status = null, lang = 'en', items = [first, second] } = {}) => {
    const email = 'reader' + id + '@example.com';
    db.prepare("INSERT INTO users (id,email,password_hash,lang) VALUES (?,?,'',?)").run(id, email, lang);
    if (newsletter) db.prepare('INSERT INTO newsletter_subscribers (email) VALUES (?)').run(email);
    db.prepare('INSERT INTO checkout_intents(user_id, ids, lang, created_at) VALUES (?,?,?,?)').run(
      id,
      items.map((s) => s.id).join(','),
      lang,
      new Date(starts - 5 * hour).toISOString()
    );
    if (status) {
      db.prepare(
        `INSERT INTO orders (id,user_id,product_id,product_name,amount_cents,currency,provider,status)
        VALUES (?,?,?,'test',100,'USD','usdt_bep20',?)`
      ).run('o' + id, id, first.id, status);
      db.prepare('INSERT INTO order_sessions (order_id,session_id,price_cents) VALUES (?,?,100)').run(
        'o' + id,
        first.id
      );
    }
    return email;
  };
  return { db, insert };
}

test('marketing is optional and one-time, payment review and purchased items suppress incomplete checkout', async (t) => {
  const { db, insert } = setup(t);
  const interested = insert(1, { lang: 'ka' });
  const paid = insert(2, { status: 'paid', newsletter: false });
  insert(3, { status: 'awaiting_confirmation' });
  insert(4, { newsletter: false });
  const unsub = insert(5);
  await unsubscribe(db, unsub);
  insert(6, { items: [{ id: 'unknown' }] });
  const deliveries = [];
  const out = async (letter) => deliveries.push(letter);
  await runReminders(db, starts - 25 * hour, out);
  assert.equal(deliveries.length, 0);
  await runReminders(db, starts - 4 * hour, out);
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].to, paid);
  assert.ok(deliveries[0].text.includes('/account/webinars/' + first.id));
  await Promise.all([runReminders(db, starts - 3 * hour, out), runReminders(db, starts - 3 * hour, out)]);
  assert.equal(deliveries.length, 2);
  assert.equal(deliveries[1].to, interested);
  assert.ok(deliveries[1].text.includes(first.title.ka));
  assert.ok(deliveries[1].text.includes('/checkout?ids=' + first.id + ',' + second.id));
  assert.match(deliveries[1].text, /unsubscribe\?token=/);
  await runReminders(db, starts - hour, out);
  assert.equal(deliveries.length, 2);
});

test('started webinars generate neither kind of reminder', async (t) => {
  const { db, insert } = setup(t);
  insert(1, { status: 'paid' });
  insert(2);
  const deliveries = [];
  await runReminders(db, starts + hour, async (letter) => deliveries.push(letter));
  assert.equal(deliveries.length, 0);
});

test('failed deliveries are eligible to retry', async (t) => {
  const { db, insert } = setup(t);
  insert(1, { status: 'paid' });
  insert(2);
  t.mock.method(console, 'error', () => {});
  await runReminders(db, starts - 2 * hour, async () => {
    throw new Error('simulated');
  });
  const deliveries = [];
  await runReminders(db, starts - hour, async (letter) => deliveries.push(letter));
  assert.equal(deliveries.length, 2);
});
