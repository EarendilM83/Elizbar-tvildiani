import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'elizbar-admin-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
Object.assign(process.env, {
  NODE_ENV: 'test',
  STATIC_EXPORT: '1',
  DATABASE_PATH: join(dir, 'site.sqlite'),
  ADMIN_EMAILS: 'admin@example.org,pending@example.org',
  ADMIN_EMAIL: '',
  BREVO_API_KEY: '',
  USDT_BEP20_ADDRESS: '0x962c965757cdc061a215a658fa54a6054f069324',
});
const { openDb } = await import('../server/db.js');
const { createApp } = await import('../server/index.js');
const { hashPassword } = await import('../server/auth.js');
const { sessions, allSessions, modules, anySession } = await import('../server/catalog.js');
const { registry, editable, textId } = await import('../server/content/texts.js');
const { emailTemplates } = await import('../server/content/emails.js');
const { loadContent } = await import('../server/content/index.js');
const { brevoStatus, devOutbox } = await import('../server/email.js');
const { config } = await import('../server/config.js');
const { getAccess } = await import('../server/orders.js');
const { collect } = await import('../scripts/content/build-texts.js');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAKklEQVR42u3OMQEAAAgDoC251Y3hAwlIQGcqBAIBAoFAIBAIBAKBQPAnWAZ1AAF2pwGgAAAAAElFTkSuQmCC', 'base64');

async function site(t) {
  const db = openDb(':memory:');
  const server = createApp({ db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
    db.close();
    // The content is shared by the process. Leave the next test with the original site.
    const clean = openDb(':memory:');
    loadContent(clean);
    clean.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const cookies = {};
  const ids = {};
  const password = 'correct horse battery';
  const hash = await hashPassword(password);
  for (const role of ['admin', 'pending', 'student']) {
    ids[role] = db.prepare('INSERT INTO users(email,name,password_hash,email_verified_at) VALUES (?,?,?,?)')
      .run(role + '@example.org', role === 'student' ? 'Nino <b>Test</b>' : '', hash, role === 'pending' ? null : '2027-01-01').lastInsertRowid;
    const sid = randomBytes(32).toString('base64url');
    db.prepare("INSERT INTO sessions (user_id,token_hash,expires_at) VALUES (?,?,'2099-01-01')").run(ids[role], createHash('sha256').update(sid).digest('hex'));
    cookies[role] = 'sid=' + sid;
  }
  async function call(role, path, body, method = body === undefined ? 'GET' : 'POST', headers = {}) {
    const response = await fetch(base + path, {
      method, redirect: 'manual',
      headers: { cookie: cookies[role] || '', ...(body === undefined || Buffer.isBuffer(body) ? {} : { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
    const json = response.headers.get('content-type')?.includes('application/json');
    return { status: response.status, headers: response.headers, body: json ? await response.json() : await response.text() };
  }
  const page = async (path, role) => (await call(role, path)).body;
  return { db, call, page, ids, password };
}

const webinar = (more = {}) => ({
  title: { en: 'Calm Under Pressure', ka: 'სიმშვიდე წნეხის ქვეშ' },
  description: { en: 'Stay present when it counts.', ka: '' },
  question: { en: 'What does your body do first?', ka: 'რას აკეთებს სხეული თავდაპირველად?' },
  exercise: { en: 'Notice one signal.', ka: 'შენიშნე ერთი ნიშანი.' },
  audience: { en: '', ka: '' },
  date: '2099-05-20', time: '19:30', durationMin: 60, price: '35.50', moduleId: null, visible: true,
  image: { en: null, ka: null }, video: { en: '', ka: '' }, chapters: [], highlight: 'none',
  links: { meeting: 'https://meet.example.com/private-room', telegram: '', materials: '' },
  ...more,
});

test('every bilingual text in the code is registered, so nothing on the site is left out', () => {
  const { texts, problems } = collect();
  assert.deepEqual(problems, [], 'Georgian text outside an English and Georgian pair');
  assert.deepEqual(registry, texts, 'Run `npm run texts` after changing the words in the code');
  assert(registry.length > 350);
  assert(registry.every((item) => item.places.length));
});

test('only a confirmed administrator reaches any back office page or request', async (t) => {
  const { call } = await site(t);
  const pages = ['', '/orders', '/customers', '/webinars', '/webinars/new', '/webinars/' + sessions[0].id, '/modules', '/modules/' + modules[0].id,
    '/events', '/texts', '/texts/about', '/media', '/forms', '/forms/signup', '/forms/signin', '/emails', '/emails/verify', '/emails/frame', '/settings'];
  for (const path of pages) {
    const guest = await call(null, '/admin' + path);
    assert.equal(guest.status, 302, path);
    assert.match(guest.headers.get('location'), /^\/signin\?next=/);
    for (const role of ['student', 'pending']) assert.equal((await call(role, '/admin' + path)).status, 403, path + ' ' + role);
    for (const lang of ['en', 'ka']) {
      const { status, body, headers } = await call('admin', '/admin' + path + '?lang=' + lang);
      assert.equal(status, 200, path);
      assert(body.includes(`<html lang="${lang}"`));
      assert.doesNotMatch(body, /undefined|\[object Object\]|NaN/, path);
      assert.match(headers.get('content-security-policy'), /script-src 'self'/);
      assert.match(headers.get('cache-control'), /no-store/);
      assert.match(headers.get('x-robots-tag'), /noindex/);
    }
  }
  const requests = [
    ['POST', '/texts', { items: [] }], ['POST', '/images', png], ['PUT', '/media', {}], ['POST', '/webinars', webinar()], ['PUT', '/webinars/' + sessions[0].id, webinar()],
    ['DELETE', '/webinars/' + sessions[0].id, {}], ['PUT', '/forms/signup', { fields: [] }], ['DELETE', '/forms/signup', {}], ['PUT', '/emails/verify', {}],
    ['POST', '/emails/verify/test', {}], ['PUT', '/settings', {}], ['POST', '/brevo/sync', {}], ['GET', '/brevo'],
  ];
  for (const [method, path, body] of requests)
    for (const [role, status] of [[null, 401], ['student', 403], ['pending', 403]])
      assert.equal((await call(role, '/admin/api' + path, body, method, Buffer.isBuffer(body) ? { 'Content-Type': 'image/png' } : {})).status, status, path + ' ' + role);
  assert.equal((await call('admin', '/admin/api/settings', {}, 'PUT', { origin: 'https://attacker.test' })).status, 403);
  assert.equal((await call('admin', '/admin/unknown')).status, 404);
  assert.equal((await call('admin', '/admin')).body.includes('Overview'), true, 'English is the default language');
});

test('edited texts appear on the site in each language and can never add markup', async (t) => {
  const { call, page } = await site(t);
  const id = textId('I’m Elizbar.', 'მე ელიზბარი ვარ.');
  const save = (items) => call('admin', '/admin/api/texts', { items });
  assert.equal((await save([{ id, en: 'Hi, I’m "Elizbar" & glad you came', ka: 'გამარჯობა, მე "ელიზბარი" ვარ' }])).status, 200);
  assert.match(await page('/about'), /<h1>Hi, I’m “Elizbar” & glad you came<\/h1>/);
  assert.match(await page('/about?lang=ka'), /<h1>გამარჯობა, მე „ელიზბარი“ ვარ<\/h1>/);
  const bad = await save([{ id, en: '<img src=x onerror=alert(1)>', ka: 'კარგი' }]);
  assert.deepEqual([bad.status, bad.body.error, bad.body.id, bad.body.lang], [400, 'brackets', id, 'en']);
  assert.equal((await save([{ id, en: '  ', ka: 'კარგი' }])).body.error, 'empty');
  assert.equal((await save([{ id: 'unknown', en: 'a', ka: 'b' }])).status, 400);

  const hero = registry.find((item) => item.en.startsWith('Psychology for <span>'));
  assert.equal(editable(hero.en), 'Psychology for [everyday life.]');
  await save([{ id: hero.id, en: 'Psychology for\n[real life.]', ka: editable(hero.ka) }]);
  assert.match(await page('/'), /<h1>Psychology for<br><span>real life\.<\/span><\/h1>/);

  const counted = registry.find((item) => item.en === '{count} of {total} webinars included');
  assert.equal((await save([{ id: counted.id, en: '{count} webinars', ka: editable(counted.ka) }])).body.error, 'placeholder');
  // Words glued to a number keep the space around them.
  const minutes = registry.find((item) => item.en === ' min');
  await save([{ id: minutes.id, en: 'minutes', ka: editable(minutes.ka) }]);
  assert.match(await page('/webinars'), /90 minutes</);

  // Browser scripts receive edited words as data.
  const client = registry.find((item) => item.browser && item.en === 'Check your inbox');
  await save([{ id: client.id, en: 'Look in your inbox', ka: editable(client.ka) }]);
  assert.match(await page('/forgot'), /id="site-text">\{"Check your inbox\|[^"]+":"Look in your inbox"\}/);

  const reset = await save([{ id, en: 'I’m Elizbar.', ka: 'მე ელიზბარი ვარ.' }]);
  assert.equal(reset.body.items[0].edited, false);
  assert.match(await page('/about'), /<h1>I’m Elizbar\.<\/h1>/);
});

test('pictures are checked by content and each language can have its own', async (t) => {
  const { call, page, db } = await site(t);
  const upload = (body, type = 'image/png') => call('admin', '/admin/api/images', body, 'POST', { 'Content-Type': type });
  assert.equal((await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'))).status, 400);
  assert.equal((await upload(Buffer.from('<html><script>alert(1)</script>'), 'image/jpeg')).status, 400);
  assert.equal((await upload(png, 'image/svg+xml')).status, 400);
  const first = await upload(png);
  assert.equal(first.status, 201);
  assert.match(first.body.name, /^[a-f0-9]{24}\.png$/);
  assert(existsSync(join(dir, 'uploads', first.body.name)));
  const second = await upload(Buffer.concat([png, Buffer.from('ka')]));
  const intro = { video: { en: 'https://youtu.be/RQTh7gay-bo', ka: 'https://vimeo.com/123456789' }, chapters: [{ time: '1:05', en: 'Start', ka: '' }] };
  const save = (slots, more = intro) => call('admin', '/admin/api/media', { slots, ...more }, 'PUT');
  assert.equal((await save({ portrait: { en: '../../.env', ka: null } })).status, 400);
  assert.equal((await save({ portrait: { en: 'a'.repeat(24) + '.png', ka: null } })).status, 400, 'Only stored files can be chosen');
  assert.equal((await save({}, { ...intro, video: { en: 'javascript:alert(1)', ka: '' } })).body.error, 'video');
  assert.equal((await save({ portrait: { en: first.body.name, ka: second.body.name }, 'home-welcome': { en: first.body.name, ka: null } })).status, 200);
  const [en, ka] = [await page('/about'), await page('/about?lang=ka')];
  assert(en.includes(`src="${first.body.url}"`) && !en.includes(second.body.url));
  assert(ka.includes(`src="${second.body.url}"`));
  assert(en.includes('youtube-nocookie.com/embed/RQTh7gay-bo') && ka.includes('player.vimeo.com/video/123456789'));
  assert(en.includes('<b>1:05</b> Start') && ka.includes('<b>1:05</b> Start'), 'English stands in for a missing translation');
  const home = await page('/?lang=ka');
  assert(home.includes('stage-photo') && home.includes(first.body.url) && !home.includes('class="stage-art sculpture"'));
  const file = await call(null, first.body.url);
  assert.equal(file.headers.get('content-type'), 'image/png');
  assert.match(file.headers.get('content-security-policy'), /default-src 'none'/);
  for (const path of ['/uploads/..%2fsite.sqlite', '/uploads/site.sqlite', '/uploads/' + 'b'.repeat(24) + '.png']) assert.equal((await call(null, path)).status, 404);
  assert.equal(db.prepare('SELECT count(*) n FROM media_files').get().n, 2);
});

test('a new webinar goes on sale, keeps its private links private and survives being hidden', async (t) => {
  const { call, page, db, ids } = await site(t);
  const count = sessions.length;
  const add = (more) => call('admin', '/admin/api/webinars', webinar(more));
  for (const [more, field] of [[{ title: { en: '', ka: 'ა' } }, 'title'], [{ date: '2099-02-31' }, 'date'], [{ price: '0' }, 'price'], [{ price: '-5' }, 'price'], [{ durationMin: 5 }, 'durationMin'],
    [{ moduleId: 'nope' }, 'moduleId'], [{ links: { meeting: 'http://insecure.test' } }, 'links.meeting'], [{ video: { en: 'https://evil.test/x' } }, 'video'], [{ id: 'Bad Slug' }, 'id'], [{ id: sessions[0].id }, 'id']]) {
    const result = await add(more);
    assert(result.status >= 400, field);
    assert.equal(result.body.field, field);
  }
  const created = await add();
  assert.deepEqual([created.status, created.body.id], [201, 'calm-under-pressure']);
  assert.equal(sessions.length, count + 1);
  const item = anySession('calm-under-pressure');
  assert.equal(item.startsAt, '2099-05-20T15:30:00.000Z', 'Tbilisi time');
  assert.equal(item.priceCents, 3550);
  const en = await page('/webinars/calm-under-pressure');
  assert(en.includes('Stay present when it counts.') && !en.includes('private-room') && !en.includes('Inside a session'));
  assert((await page('/webinars/calm-under-pressure?lang=ka')).includes('სიმშვიდე წნეხის ქვეშ'));
  assert((await page('/sitemap.xml')).includes('calm-under-pressure'));
  assert(!(await page('/checkout?ids=calm-under-pressure')).includes('private-room'));

  const order = await call('student', '/api/orders', { sessionIds: [item.id], provider: 'usdt_bep20', lang: 'en' });
  assert.equal(order.status, 201);
  assert.equal(order.body.order.amount, 35.5);
  assert.equal((await call('admin', '/admin/api/webinars/' + item.id, undefined, 'DELETE')).status, 409, 'An ordered webinar stays');
  db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(order.body.order.id);
  assert.equal(getAccess(db, ids.student)[0].meetingUrl, 'https://meet.example.com/private-room');

  assert.equal((await call('admin', '/admin/api/webinars/' + item.id, webinar({ visible: false, price: '99' }), 'PUT')).status, 200);
  assert.equal((await call(null, '/webinars/' + item.id)).status, 404);
  assert.equal((await call(null, '/checkout?ids=' + item.id)).status, 404);
  assert.equal((await call('admin', '/api/orders', { sessionIds: [item.id], provider: 'usdt_bep20' })).status, 400);
  assert((await page('/account/webinars/' + item.id, 'student')).includes('private-room'));
  assert.equal(allSessions.length, count + 1);

  const spare = await add({ title: { en: 'Spare', ka: '' } });
  assert.equal((await call('admin', '/admin/api/webinars/' + spare.body.id, undefined, 'DELETE')).status, 200);
  assert.equal((await call('admin', '/admin/api/webinars/' + sessions[0].id, undefined, 'DELETE')).status, 409);
});

test('hiding a module keeps its webinars on sale one by one', async (t) => {
  const { call, page } = await site(t);
  const m = modules[0];
  const member = m.sessionIds[0];
  const body = { title: m.title, description: m.description, visible: false, image: {}, video: {}, links: {}, highlight: 'none' };
  assert.equal((await call('admin', '/admin/api/modules/' + m.id, body, 'PUT')).status, 200);
  assert.equal((await call(null, '/modules/' + m.id)).status, 404);
  const detail = await page('/webinars/' + member);
  assert(!detail.includes('/modules/' + m.id));
  const checkout = await page('/checkout?ids=' + member);
  assert(checkout.includes(`value="${member}" checked`));
});

test('checkout questions follow the owner’s order and are checked on the server', async (t) => {
  const { call, page, db } = await site(t);
  const blank = { en: '', ka: '' };
  const field = (id, type, en, more) => ({ id, type, label: { en, ka: '' }, placeholder: blank, help: blank, options: [], enabled: true, required: false, ...more });
  const fields = [
    field('goal', 'select', 'Your goal', { required: true, options: [{ en: 'Work', ka: 'სამსახური' }, { en: 'Family', ka: 'ოჯახი' }] }),
    field('', 'phone', 'Best phone number'),
    field('email', 'email', 'Receipt goes to', { enabled: false, required: false }),
    field('name', 'text', 'Name on the certificate'),
  ];
  const saved = await call('admin', '/admin/api/forms/checkout', { fields }, 'PUT');
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.fields.map((f) => f.id), ['goal', 'best-phone-number', 'email', 'name', 'newsletter']);
  assert.equal(saved.body.fields[2].enabled, true, 'The email address can’t be switched off');
  const html = await page('/checkout?ids=' + sessions[0].id, 'student');
  const at = (text) => html.indexOf(text);
  assert(at('Your goal') > 0 && at('Your goal') < at('Best phone number') && at('Best phone number') < at('Receipt goes to') && at('Receipt goes to') < at('Name on the certificate'));
  assert(html.includes('Nino &lt;b&gt;Test&lt;/b&gt;'));
  assert((await page('/checkout?lang=ka&ids=' + sessions[0].id, 'student')).includes('>სამსახური</option>'));

  const buy = (answers) => call('student', '/api/orders', { sessionIds: [sessions[0].id], provider: 'usdt_bep20', lang: 'en', answers });
  for (const answers of [undefined, {}, { goal: 'Fame' }, { goal: 'Work', 'best-phone-number': 'call me' }]) {
    const result = await buy(answers);
    assert.equal(result.status, 400);
    assert.equal(result.body.error, 'invalid_field');
  }
  assert.equal(db.prepare('SELECT count(*) n FROM orders').get().n, 0);
  const order = await buy({ goal: 'Work', 'best-phone-number': '+995 555 12 34 56', secret: 'ignored' });
  assert.equal(order.status, 201);
  assert.deepEqual(db.prepare('SELECT field, label, value FROM form_answers ORDER BY rowid').all().map((r) => ({ ...r })), [
    { field: 'goal', label: 'Your goal', value: 'Work' }, { field: 'best-phone-number', label: 'Best phone number', value: '+995 555 12 34 56' }]);
  const admin = await page('/admin/orders/' + order.body.order.id, 'admin');
  assert(admin.includes('+995 555 12 34 56') && admin.includes('&lt;b&gt;Test') && !admin.includes('<b>Test'));

  for (const [bad, error] of [[field('x', 'select', 'One', { options: [{ en: 'Only', ka: '' }] }), 'options'], [field('x', 'script', 'Odd'), 'type'], [field('x', 'text', ''), 'empty'], [field('x', 'text', '<b>'), 'brackets']])
    assert.equal((await call('admin', '/admin/api/forms/checkout', { fields: [bad] }, 'PUT')).body.error, error);
  assert.equal((await call('admin', '/admin/api/forms/checkout', undefined, 'DELETE')).body.fields[0].id, 'email');
});

test('registration can be rearranged but never locks anyone out', async (t) => {
  const { call, page, db, password } = await site(t);
  const blank = { en: '', ka: '' };
  const saved = await call('admin', '/admin/api/forms/signup', { google: false, fields: [
    { id: 'city', type: 'text', label: { en: 'City', ka: 'ქალაქი' }, placeholder: blank, help: blank, required: true, enabled: true },
    { id: 'password', label: { en: 'Secret word', ka: '' }, placeholder: blank, help: blank, enabled: false, required: false, type: 'text' },
  ] }, 'PUT');
  assert.deepEqual(saved.body.fields.map((f) => [f.id, f.type, f.enabled]), [['city', 'text', true], ['password', 'password', true], ['name', 'text', true], ['email', 'email', true], ['newsletter', 'checkbox', true]]);
  const html = await page('/signup');
  assert(html.includes('Secret word') && html.includes('type="password"') && html.includes('name="q_city"') && !html.includes('data-google='));
  assert.equal((await page('/signin')).includes('data-google='), true);
  const join = (answers, email = 'new@example.org') => call(null, '/api/auth/signup', { email, password: 'long enough', name: 'New', answers });
  const refused = await join({});
  assert.deepEqual([refused.status, refused.body.field], [400, 'city']);
  assert.equal(db.prepare("SELECT 1 FROM users WHERE email = 'new@example.org'").get(), undefined);
  assert.equal((await join({ city: 'Kutaisi' })).status, 201);
  const user = db.prepare("SELECT id FROM users WHERE email = 'new@example.org'").get();
  assert((await page('/admin/customers/' + user.id, 'admin')).includes('Kutaisi'));
  // Existing customers are asked in their profile instead of being shut out.
  assert.equal((await call(null, '/api/auth/signin', { email: 'student@example.org', password })).status, 200);
  assert((await page('/account', 'student')).includes('Finish your profile'));
  assert.equal((await call('student', '/api/auth/profile', { name: 'Nino', answers: { city: 'Batumi' } }, 'PATCH')).status, 200);
  assert(!(await page('/account', 'student')).includes('Finish your profile'));
  assert((await page('/account/profile', 'student')).includes('value="Batumi"'));
  // Sign-in takes no extra questions, whatever is sent.
  const signin = await call('admin', '/admin/api/forms/signin', { fields: [{ id: 'extra', type: 'text', label: { en: 'Extra', ka: '' }, required: true }] }, 'PUT');
  assert.deepEqual(signin.body.fields.map((f) => f.id), ['email', 'password', 'remember']);
});

test('customers change their own password and other devices are signed out', async (t) => {
  const { call, db, ids, password } = await site(t);
  const other = await call(null, '/api/auth/signin', { email: 'student@example.org', password });
  const elsewhere = other.headers.getSetCookie().find((c) => c.startsWith('sid=')).split(';')[0];
  const change = (body, role = 'student') => call(role, '/api/auth/password', body);
  assert.equal((await change({ current: password, password: 'another good one' }, null)).status, 401);
  assert.equal((await change({ current: 'wrong', password: 'another good one' })).body.error, 'wrong_password');
  assert.equal((await change({ current: password, password: 'short' })).body.error, 'weak_password');
  assert.equal((await change({ current: password, password: 'another good one' })).status, 200);
  assert.equal((await call('student', '/api/auth/me')).body.user.email, 'student@example.org', 'This device stays signed in');
  assert.equal((await call(null, '/api/auth/me', undefined, 'GET', { cookie: elsewhere })).body.user, null);
  assert.equal((await call(null, '/api/auth/signin', { email: 'student@example.org', password })).status, 401);
  assert.equal((await call(null, '/api/auth/signin', { email: 'student@example.org', password: 'another good one' })).status, 200);
  assert.equal(devOutbox.at(-1).to, 'student@example.org');
  assert.match(devOutbox.at(-1).subject, /password was changed/);
  db.prepare("UPDATE users SET password_hash = '' WHERE id = ?").run(ids.student);
  assert.equal((await change({ current: '', password: 'another good one' })).body.error, 'no_password');
});

test('emails use the edited words, keep what they need and test only the administrator', async (t) => {
  const { call } = await site(t);
  const original = emailTemplates.find((e) => e.id === 'reset');
  const body = {};
  for (const lang of ['en', 'ka']) body[lang] = { subject: original.subject[lang], button: original.button[lang], body: original.body[lang] };
  const edited = structuredClone(body);
  edited.en = { subject: 'A new password for {name}', button: 'Pick one now', body: 'Dear {name}!\n\n{link}\n\nSee you soon' };
  const save = (value) => call('admin', '/admin/api/emails/reset', value, 'PUT');
  assert.deepEqual((({ error, part, lang, name }) => ({ error, part, lang, name }))((await save({ ...edited, ka: { ...edited.ka, body: 'ბმულის გარეშე' } })).body), { error: 'missing', part: 'body', lang: 'ka', name: 'link' });
  assert.equal((await save({ ...edited, en: { ...edited.en, body: '{link} {password}' } })).body.error, 'placeholder');
  assert.equal((await save({ ...edited, en: { ...edited.en, body: '<a href="https://evil.test">{link}</a>' } })).body.error, 'brackets');
  assert.equal((await save(edited)).status, 200);
  await call(null, '/api/auth/forgot', { email: 'student@example.org' });
  const mail = devOutbox.at(-1);
  assert.equal(mail.subject, 'A new password for Nino <b>Test</b>'.replace(/ for .*/, ' for'), 'A name with a slash could hide a link, so it is left out');
  assert.match(mail.html, />Pick one now<\/a>/);
  assert.match(mail.text, /\/reset\?token=[\w-]+&lang=en/);
  assert(!mail.html.includes('<b>Test'));

  const preview = await call('admin', '/admin/api/emails/reset/preview', { ...edited, lang: 'ka' });
  assert(preview.body.html.includes('ნინო') && preview.body.html.includes('lang="ka"'));
  const sent = devOutbox.length;
  const trial = await call('admin', '/admin/api/emails/reset/test', { ...edited, lang: 'en', to: 'someone@else.test' });
  assert.deepEqual([trial.status, trial.body.to, devOutbox.length, devOutbox.at(-1).to], [200, 'admin@example.org', sent + 1, 'admin@example.org']);
  assert.equal((await call('admin', '/admin/api/emails/reset', undefined, 'DELETE')).status, 200);
  for (const { id, subject, body: text, button, needs } of emailTemplates)
    for (const lang of ['en', 'ka']) {
      assert(subject[lang] && text[lang], id);
      assert(needs.every((name) => text[lang].includes(`{${name}}`)), id + ' ' + lang);
      assert.equal(!!button.en, !!button.ka);
    }
});

test('Brevo status explains what is missing and never reveals the key', async () => {
  assert.deepEqual(await brevoStatus(), { key: false, sender: null, list: null, error: null });
  const before = { ...config.brevo };
  Object.assign(config.brevo, { apiKey: 'test-key', fromEmail: 'Hello@Site.test' });
  config.brevoNewsletterListId = 7;
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  try {
    const ready = await brevoStatus(async (url) => reply(200, url.endsWith('/senders') ? { senders: [{ email: 'hello@site.test', active: true }] } : { name: 'News' }));
    assert.deepEqual(ready, { key: true, sender: true, list: 'News', error: null });
    assert.equal((await brevoStatus(async () => reply(401, {}))).error, 'key');
    assert.equal((await brevoStatus(async () => { throw new Error('offline'); })).error, 'unreachable');
    const unfinished = await brevoStatus(async (url) => (url.endsWith('/senders') ? reply(200, { senders: [] }) : reply(404, {})));
    assert.deepEqual([unfinished.sender, unfinished.list], [false, false]);
    assert(!JSON.stringify(ready).includes('test-key'));
  } finally {
    Object.assign(config.brevo, before);
    config.brevoNewsletterListId = null;
  }
});

test('settings change the footer, the featured slide and shared private links', async (t) => {
  const { call, page, db, ids } = await site(t);
  const body = { social: { youtube: '', linkedin: '', tiktok: 'https://www.tiktok.com/@elizbar', instagram: '', facebook: '', preply: true }, featured: sessions[0].id, legalDraft: false, links: { telegram: 'https://t.me/everyone', meeting: '', materials: '' } };
  assert.equal((await call('admin', '/admin/api/settings', { ...body, social: { ...body.social, tiktok: 'javascript:alert(1)' } }, 'PUT')).body.field, 'social.tiktok');
  assert.equal((await call('admin', '/admin/api/settings', body, 'PUT')).status, 200);
  const home = await page('/');
  assert(home.includes('https://www.tiktok.com/@elizbar') && !home.includes('>Instagram') && !home.includes('youtube.com/@lifeatplay'));
  assert(home.includes(`<h2>${sessions[0].title.en}</h2>`) && !home.includes('t.me/everyone'));
  assert(!(await page('/terms')).includes('Draft for review'));
  const order = await call('student', '/api/orders', { sessionIds: [sessions[0].id], provider: 'usdt_bep20' });
  db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(order.body.order.id);
  assert.equal(getAccess(db, ids.student)[0].telegramUrl, 'https://t.me/everyone');
});

test('only an administrator’s preview may be framed, and it leaves their language alone', async (t) => {
  const { call } = await site(t);
  const framed = await call('admin', '/signup?preview=1&lang=ka');
  assert.equal(framed.status, 200);
  assert.equal(framed.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(framed.headers.getSetCookie().length, 0);
  for (const role of [null, 'student']) assert.equal((await call(role, '/about?preview=1')).headers.get('x-frame-options'), 'DENY');
  assert.equal((await call('student', '/signup?preview=1')).status, 302);
});

test('back office styles use only published Atlassian tokens', () => {
  const read = (file) => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
  const known = new Set(read('admin-tokens.css').match(/--ds-[\w-]+(?=:)/g));
  for (const [, name] of read('admin.css').matchAll(/var\((--ds-[\w-]+)/g)) assert(known.has(name), name);
  assert.doesNotMatch(read('admin.js'), /innerHTML|insertAdjacentHTML|\beval\(/);
});
