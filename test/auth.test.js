import { test } from 'node:test';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { OAuth2Client } from 'google-auth-library';
import express from 'express';

Object.assign(process.env, {
  NODE_ENV: 'test',
  REQUIRE_EMAIL_VERIFICATION: 'true',
  BREVO_API_KEY: '',
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-secret',
  BASE_URL: 'http://localhost:3000',
  ADMIN_EMAILS: 'admin@example.com',
});

const { openDb } = await import('../server/db.js');
const { devOutbox } = await import('../server/email.js');
const { authRoutes, safeNext } = await import('../server/auth.js');
const { newsletterRoutes, subscribed } = await import('../server/newsletter.js');
const { accountPages } = await import('../server/account-pages.js');

async function fixture(t) {
  const db = openDb(':memory:');
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.lang = req.query.lang === 'ka' ? 'ka' : 'en';
    req.cookies = Object.fromEntries((req.headers.cookie || '').split('; ').map((p) => p.split('=')));
    next();
  });
  const hooks = {};
  authRoutes(app, db, hooks);
  Object.assign(hooks, newsletterRoutes(app, db));
  accountPages(app, db);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const client = () => {
    const cookies = {};
    return async (path, body, method = body ? 'POST' : 'GET') => {
      const response = await fetch(origin + path, {
        method,
        redirect: 'manual',
        body: body && JSON.stringify(body),
        headers: {
          'Content-Type': 'application/json',
          cookie: Object.entries(cookies)
            .map((pair) => pair.join('='))
            .join('; '),
        },
      });
      for (const cookie of response.headers.getSetCookie()) {
        const [key, value] = cookie.split(';')[0].split('=');
        cookies[key] = value;
      }
      const data = response.headers.get('content-type')?.includes('json')
        ? await response.json()
        : await response.text();
      return { status: response.status, location: response.headers.get('location'), data };
    };
  };
  return { db, client };
}

function mail(email, path) {
  const letter = devOutbox.findLast((m) => m.to === email && m.text.includes(path + '?'));
  return new URL(letter.text.split('\n').find((line) => line.includes(path + '?')));
}

test('verification, local checkout return, profile, opt-in and sign-out', async (t) => {
  const { db, client } = await fixture(t);
  const c = client();
  const sign = {
    email: 'student@example.com',
    name: 'Student',
    password: 'elephanthouse',
    newsletter: true,
    next: '/checkout?ids=one,two',
  };
  assert.equal((await c('/api/auth/signup', { ...sign, password: 'short' })).status, 400);
  assert.equal((await c('/api/auth/signup?lang=ka', sign)).data.needsVerification, true);
  assert.equal((await c('/api/auth/signup', sign)).status, 409);
  assert.equal((await c('/api/auth/me')).data.user, null);
  assert.equal((await c('/api/auth/signin', sign)).data.error, 'email_not_verified');
  assert.equal((await c('/api/auth/resend-verification?lang=ka', sign)).status, 200);
  const url = mail(sign.email, '/api/auth/verify');
  assert.equal(url.searchParams.get('lang'), 'ka');
  assert.equal((await c(url.pathname + url.search)).location, sign.next);
  assert.equal((await c(url.pathname + url.search)).location, '/signin?verified=invalid');
  const me = (await c('/api/auth/me')).data;
  assert.equal(me.user.email, sign.email);
  assert.equal(me.user.password_hash, undefined);
  assert.equal(me.newsletter, true);
  assert.equal(db.prepare('SELECT ids FROM checkout_intents').get().ids, 'one,two');
  const patch = await c('/api/auth/profile', { name: 'New name', newsletter: false }, 'PATCH');
  assert.equal(patch.data.user.name, 'New name');
  assert.equal(patch.data.newsletter, false);
  assert.equal((await c('/api/auth/signout', {})).status, 200);
  assert.equal((await c('/api/auth/profile', { name: 'X' }, 'PATCH')).status, 401);
  assert.equal((await c('/api/auth/signin', sign)).data.next, sign.next);
  assert.equal((await c('/api/auth/profile', { newsletter: true }, 'PATCH')).data.newsletter, true);
});

test('password reset revokes all old sessions and outstanding links, including concurrent reset', async (t) => {
  const { client, db } = await fixture(t);
  const a = client(),
    b = client();
  const sign = { email: 'reset@example.com', password: 'initial password' };
  await a('/api/auth/signup', sign);
  const verify = mail(sign.email, '/api/auth/verify');
  await a(verify.pathname + verify.search);
  assert.equal(db.prepare('SELECT count(*) n FROM checkout_intents').get().n, 0);
  assert.deepEqual((await b('/api/auth/forgot', { email: 'unknown@example.com' })).data, { ok: true });
  const request = async () => {
    await b('/api/auth/forgot', { email: sign.email, next: '//untrusted.test' });
    return mail(sign.email, '/reset').searchParams.get('token');
  };
  const old = await request(),
    token = await request();
  assert.equal((await b('/api/auth/reset', { token, password: 'short' })).status, 400);
  const password = 'new password';
  const attempts = await Promise.all([
    b('/api/auth/reset', { token, password }),
    b('/api/auth/reset', { token, password }),
  ]);
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
  assert.equal(attempts.find((r) => r.status === 200).data.next, '/account');
  assert.equal((await b('/api/auth/reset', { token: old, password })).status, 400);
  assert.equal((await a('/api/auth/me')).data.user, null);
  assert.equal((await b('/api/auth/me')).data.user.email, sign.email);
  assert.equal((await a('/api/auth/signin', sign)).status, 401);
  assert.equal((await a('/api/auth/signin', { ...sign, password })).status, 200);
});

test('guest subscription, signed cancellation and no account required', async (t) => {
  const { client, db } = await fixture(t);
  const c = client(),
    email = 'reader@example.com';
  assert.equal((await c('/api/newsletter/subscribe', { email: 'invalid' })).status, 400);
  assert.equal((await c('/api/newsletter/subscribe', { email })).status, 200);
  const link = mail(email, '/unsubscribe');
  const token = link.searchParams.get('token');
  assert.equal((await c(link.pathname + link.search)).status, 200);
  assert.equal((await c('/api/newsletter/unsubscribe', { token: 'x' + token })).status, 400);
  assert.equal(subscribed(db, email), true);
  assert.equal((await c('/api/newsletter/unsubscribe', { token })).status, 200);
  assert.equal(subscribed(db, email), false);
});

test('Google login uses PKCE, state, nonce and stable subject, blocks replay and unverified accounts', async (t) => {
  const { db, client } = await fixture(t);
  const a = client();
  const next = '/checkout?ids=one';
  const begin = async () =>
    new URL((await a('/api/auth/google?' + new URLSearchParams({ next, newsletter: 1 }))).location);
  let redirect = await begin();
  assert.equal(redirect.origin, 'https://accounts.google.com');
  assert.equal(redirect.searchParams.get('code_challenge_method'), 'S256');
  const callback = () => '/api/auth/google/callback?code=simulated&state=' + redirect.searchParams.get('state');
  const claims = { sub: 'test-subject', email: 'student@gmail.com', email_verified: false, name: 'Student' };
  t.mock.method(OAuth2Client.prototype, 'getToken', async ({ codeVerifier }) => {
    assert.ok(codeVerifier);
    return { tokens: { id_token: 'test-ID-token' } };
  });
  t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async ({ audience }) => {
    assert.equal(audience, process.env.GOOGLE_CLIENT_ID);
    return { getPayload: () => ({ nonce: redirect.searchParams.get('nonce'), ...claims }) };
  });
  assert.match((await client()(callback())).location, /google=failed/);
  assert.match((await a(callback())).location, /google=failed/);
  claims.email_verified = true;
  redirect = await begin();
  assert.equal((await a(callback())).location, next);
  assert.equal((await a('/api/auth/me')).data.user.email, claims.email);
  assert.match((await a(callback())).location, /google=failed/);
  redirect = await begin();
  assert.equal((await a(callback())).location, next);
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n, 1);
  assert.equal(subscribed(db, claims.email), true);
  const pending = { email: 'pending@gmail.com', password: 'registration password' };
  await client()('/api/auth/signup', pending);
  const stale = mail(pending.email, '/api/auth/verify');
  claims.email = pending.email;
  claims.sub = 'replacement-sub';
  redirect = await begin();
  assert.equal((await a(callback())).location, next);
  assert.equal((await a('/api/auth/me')).data.user.email, pending.email);
  assert.equal((await client()('/api/auth/signin', pending)).status, 401);
  assert.equal((await client()(stale.pathname + stale.search)).location, '/signin?verified=invalid');
});

test('safe local redirects and localized, escaped private pages', async (t) => {
  const { client } = await fixture(t);
  for (const url of [
    'https://other.test',
    '//other.test',
    '/\\other.test',
    '/checkout/..//other.test',
    '/api/auth/google',
  ]) {
    assert.equal(safeNext(url), '/account');
  }
  const c = client();
  for (const page of ['signin', 'signup', 'forgot', 'reset', 'unsubscribe']) {
    const r = await c('/' + page + '?lang=ka&token=%22%3E%3Cscript%3Ealert(1)%3C/script%3E');
    assert.equal(r.status, 200);
    assert.match(r.data, /<html lang="ka"/);
    assert.doesNotMatch(r.data, /<script>alert\(1\)/);
    assert.match(r.data, /noindex/);
  }
});
