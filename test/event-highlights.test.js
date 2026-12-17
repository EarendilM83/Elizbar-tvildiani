import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

Object.assign(process.env, {
  NODE_ENV: 'test',
  ADMIN_EMAILS: 'admin@example.org,pending@example.org',
  PREPLY_SYNC: 'false',
  BREVO_API_KEY: '',
});
const { openDb } = await import('../server/db.js');
const { config } = await import('../server/config.js');
const { createApp } = await import('../server/index.js');
const { sessions, modules } = await import('../server/catalog.js');
const { getEventHighlights, highlightMeta, setEventHighlight } = await import('../server/event-highlights.js');

const popular = 'difficult-conversations';
const choice = 'psychology-of-decisions';

test('each optional flame has a distinct reason in both languages', () => {
  const reasons = new Set();
  for (const [key, en, ka] of [
    ['popular', 'Popular', 'პოპულარული'],
    ['choice', 'People’s Choice', 'ხალხის რჩეული'],
    ['new', 'New', 'ახალი'],
    ['bestseller', 'Bestseller', 'ბესტსელერი'],
    ['limited', 'Limited spots', 'ადგილები შეზღუდულია'],
  ]) {
    for (const [lang, label] of Object.entries({ en, ka })) {
      const meta = highlightMeta(key, lang);
      assert.equal(meta.label, label);
      assert.match(meta.reason, lang === 'ka' ? /[ა-ჰ]/ : /[a-z]/);
      assert.notEqual(meta.reason, label);
      reasons.add(meta.reason);
    }
  }
  assert.equal(reasons.size, 10);
  for (const value of ['none', 'invalid', 'constructor', null, undefined])
    assert.equal(highlightMeta(value, 'en'), null);
});

test('only preview shows two defaults, and explicit overrides persist across environments', (t) => {
  const db = openDb(':memory:');
  const production = config.production;
  t.after(() => {
    config.production = production;
    db.close();
  });
  assert.deepEqual([...getEventHighlights(db)], [[popular, 'popular'], [choice, 'choice']]);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM event_highlights').get().count, 0);
  config.production = true;
  assert.equal(getEventHighlights(db).size, 0);
  assert.equal(setEventHighlight(db, modules[0].id, 'limited'), true);
  assert.equal(setEventHighlight(db, popular, 'none'), true);
  assert.deepEqual([...getEventHighlights(db)], [[modules[0].id, 'limited']]);
  config.production = false;
  assert.deepEqual([...getEventHighlights(db)], [[choice, 'choice'], [modules[0].id, 'limited']]);
});

test('explicit None and additional badge values survive preview migration and database reopen', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'event-badges-'));
  const file = join(dir, 'preview.sqlite');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const legacy = new DatabaseSync(file);
  legacy.exec(`CREATE TABLE event_highlights (
    event_id TEXT PRIMARY KEY,
    highlight TEXT NOT NULL CHECK (highlight IN ('none', 'popular', 'choice'))
  )`);
  legacy.prepare('INSERT INTO event_highlights VALUES (?, ?)').run(popular, 'none');
  legacy.close();
  const db = openDb(file);
  assert.equal(getEventHighlights(db).has(popular), false);
  assert.equal(setEventHighlight(db, choice, 'bestseller'), true);
  assert.equal(setEventHighlight(db, modules[0].id, 'new'), true);
  db.close();
  const reopened = openDb(file);
  assert.deepEqual([...getEventHighlights(reopened)], [[choice, 'bestseller'], [modules[0].id, 'new']]);
  reopened.close();
});

test('only verified admins may open the selector and save changes for catalog events', async (t) => {
  const db = openDb(':memory:');
  const server = createApp({ db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const cookies = {};
  for (const role of ['admin', 'student', 'pending']) {
    const id = db.prepare("INSERT INTO users(email,password_hash,email_verified_at) VALUES (?,'',?)")
      .run(role + '@example.org', role === 'pending' ? null : new Date().toISOString()).lastInsertRowid;
    const sid = randomBytes(32).toString('base64url');
    db.prepare("INSERT INTO sessions (user_id,token_hash,expires_at) VALUES (?,?,'2099-01-01')")
      .run(id, createHash('sha256').update(sid).digest('hex'));
    cookies[role] = 'sid=' + sid;
  }
  const request = (role, path, body) => fetch(base + path, {
    method: body ? 'PATCH' : 'GET',
    headers: { cookie: cookies[role] || '', 'Content-Type': 'application/json' },
    redirect: 'manual',
    body: body && JSON.stringify(body),
  });
  const set = (role, id, highlight) => request(role, '/admin/events/' + id, { highlight });
  for (const role of ['guest', 'student', 'pending']) {
    assert.equal((await request(role, '/admin/events')).status, role === 'guest' ? 302 : 403);
    assert.equal((await set(role, popular, 'new')).status, role === 'guest' ? 401 : 403);
  }
  assert.match(await (await request('admin', '/admin')).text(), /href="\/admin\/events"/);
  const html = await (await request('admin', '/admin/events?lang=ka')).text();
  assert.equal(html.match(/name="highlight"/g)?.length, sessions.length + modules.length);
  assert.match(html, /ხალხის რჩეული/);
  assert.match(html, /ადგილები შეზღუდულია/);
  assert.equal((await set('admin', 'unknown-session', 'choice')).status, 400);
  for (const value of ['unknown', '', null, ['choice'], { value: 'popular' }, undefined])
    assert.equal((await set('admin', popular, value)).status, 400);
  assert.equal(getEventHighlights(db).get(popular), 'popular');
  for (const value of ['new', 'bestseller', 'limited', 'choice', 'popular', 'none']) {
    const response = await set('admin', modules[0].id, value);
    assert.equal(response.status, 200);
    assert.equal(getEventHighlights(db).get(modules[0].id), value === 'none' ? undefined : value);
  }
  assert.equal((await set('admin', popular, 'none')).status, 200);
  assert.equal(getEventHighlights(db).has(popular), false);
});
