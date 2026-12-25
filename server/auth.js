import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { OAuth2Client } from 'google-auth-library';
import { config } from './config.js';
import { sendEmail, emails } from './email.js';
import { translator } from './content/texts.js';
import { getForm, saveAnswers } from './content/forms.js';
import { collectAnswers } from './content/fields.js';

const scrypt = promisify(_scrypt);
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
const now = () => new Date().toISOString();
const inHours = (hours) => new Date(Date.now() + hours * 3600e3).toISOString();
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.production, path: '/' };
const emailOf = (value) => (typeof value === 'string' && value.length <= 320 ? value.trim().toLowerCase() : '');
const cleanName = (value) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 80);
export const validEmail = (email) => Buffer.byteLength(email) <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const isAdmin = (u) => !!u?.email_verified_at && config.adminEmails.includes(u.email.toLowerCase());
const publicUser = (u) =>
  u ? { id: u.id, email: u.email, name: u.name, emailVerified: !!u.email_verified_at, isAdmin: isAdmin(u) } : null;
const reply = (req, res, status, error, en, ka) =>
  res.status(status).json({ error, message: translator(req.lang)(en, ka) });
const retry = (req, res) =>
  reply(req, res, 429, 'too_many_tries', 'Try again in 15 minutes.', 'ხელახლა სცადეთ 15 წუთში.');
const expired = (req, res) =>
  reply(
    req,
    res,
    400,
    'invalid_token',
    'This link is no longer valid. Request a new one.',
    'ბმული აღარ მოქმედებს. მოითხოვეთ ახალი ბმული.'
  );
const weak = (req, res) =>
  reply(req, res, 400, 'weak_password', 'Use 8 to 256 characters.', 'გამოიყენეთ 8-დან 256-მდე სიმბოლო.');
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

export function safeNext(value) {
  if (typeof value !== 'string' || value.length > 2000 || /[\\\u0000-\u001f]/.test(value)) return '/account';
  if (!value.startsWith('/') || value.startsWith('//')) return '/account';
  const url = new URL(value, config.baseUrl);
  if (!/^\/(?:account|admin|checkout|success|webinars|services|modules|about)(?:\/|$)/.test(url.pathname))
    return '/account';
  return url.pathname + url.search + url.hash;
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
export async function checkPassword(password, stored) {
  const [, saltHex, keyHex] = String(stored).split('$');
  if (!saltHex || !keyHex) return false;
  const key = await scrypt(password, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(keyHex, 'hex');
  return want.length === key.length && timingSafeEqual(want, key);
}

// Bound memory even under a stream of different addresses.
const tries = new Map();
export function limited(key, limit = 10) {
  const time = Date.now();
  let entry = tries.get(key);
  if (!entry || entry.until <= time) {
    if (tries.size >= 10000) tries.delete(tries.keys().next().value);
    entry = { count: 0, until: time + 900000 };
    tries.set(key, entry);
  }
  return ++entry.count > limit;
}

export const googleEnabled = () =>
  !!(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
const googleClient = () =>
  new OAuth2Client({
    clientId: process.env.GOOGLE_CLIENT_ID.trim(),
    clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim(),
    redirectUri: config.baseUrl + '/api/auth/google/callback',
  });

function prepareAuth(db) {
  const hasColumn = (table, column) =>
    db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .some((c) => c.name === column);
  if (!hasColumn('users', 'lang')) db.exec("ALTER TABLE users ADD COLUMN lang TEXT NOT NULL DEFAULT 'en'");
  if (!hasColumn('users', 'google_sub')) db.exec('ALTER TABLE users ADD COLUMN google_sub TEXT');
  if (!hasColumn('email_tokens', 'return_to'))
    db.exec("ALTER TABLE email_tokens ADD COLUMN return_to TEXT NOT NULL DEFAULT '/account'");
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users(google_sub);
    CREATE TABLE IF NOT EXISTS google_logins (
      state_hash TEXT PRIMARY KEY,
      verifier TEXT NOT NULL,
      return_to TEXT NOT NULL,
      newsletter INTEGER NOT NULL,
      expires_at TEXT NOT NULL
    );
  `);
}

export function authRoutes(app, db, hooks = {}) {
  prepareAuth(db);
  const byId = db.prepare('SELECT * FROM users WHERE id = ?');
  const byEmail = db.prepare('SELECT * FROM users WHERE email = ?');
  const getSession = db.prepare(
    'SELECT users.* FROM sessions JOIN users ON user_id = users.id WHERE token_hash = ? AND expires_at > ?'
  );
  const tokenFor = db.prepare(
    'SELECT * FROM email_tokens WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?'
  );
  const endSessions = db.prepare('DELETE FROM sessions WHERE user_id = ?');
  const revokeLinks = db.prepare('UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL');

  function startSession(req, res, id, remember = true) {
    const token = secret();
    db.prepare('DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?').run(
      now(),
      sha256(req.cookies?.sid || '')
    );
    db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').run(
      sha256(token),
      id,
      inHours(remember ? 24 * 30 : 12)
    );
    db.prepare('UPDATE users SET lang = ? WHERE id = ?').run(req.lang || 'en', id);
    res.cookie('sid', token, remember ? { ...cookieOptions, maxAge: 30 * 864e5 } : cookieOptions);
  }

  async function sendLink(user, purpose, next, lang) {
    const token = secret();
    const reset = purpose === 'reset';
    const url = new URL(reset ? '/reset' : '/api/auth/verify', config.baseUrl);
    url.searchParams.set('token', token);
    url.searchParams.set('lang', lang);
    db.prepare(
      'INSERT INTO email_tokens (token_hash,user_id,purpose,expires_at,return_to) VALUES (?,?,?,?,?)'
    ).run(sha256(token), user.id, purpose, inHours(reset ? 1 : 24), safeNext(next));
    try {
      await sendEmail({ to: user.email, name: user.name, ...emails[purpose](user.name, url.href, lang) });
    } catch (error) {
      console.error('[account email]', error.message);
    }
  }

  async function optIn(user, next) {
    try {
      await hooks.onSignup(user);
    } catch (error) {
      console.error('[signup newsletter]', error.message);
      return;
    }
    const url = new URL(next, config.baseUrl);
    const ids = url.searchParams.get('ids');
    if (url.pathname !== '/checkout' || !ids || !/^[a-z\d-]+(,[a-z\d-]+)*$/.test(ids)) return;
    db.prepare(
      `INSERT INTO checkout_intents (user_id,ids,lang) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET ids=excluded.ids,lang=excluded.lang,created_at=datetime('now'),sent_at=NULL`
    ).run(user.id, ids, user.lang);
  }

  app.use((req, res, next) => {
    if (req.cookies?.sid) req.user = getSession.get(sha256(req.cookies.sid), now());
    if (req.user || req.path.startsWith('/api/auth/')) res.set('Cache-Control', 'no-store');
    next();
  });

  app.post(
    '/api/auth/signup',
    wrap(async (req, res) => {
      const email = emailOf(req.body?.email);
      const name = cleanName(req.body?.name);
      const password = String(req.body?.password || '');
      const next = safeNext(req.body?.next);
      if (!validEmail(email))
        return reply(req, res, 400, 'invalid_email', 'Enter a valid email address.', 'შეიყვანეთ სწორი ელფოსტა.');
      if (password.length < 8 || password.length > 256) return weak(req, res);
      const details = collectAnswers(getForm(db, 'signup').fields, req.body?.answers, req.lang);
      if (details.error) return res.status(400).json({ error: 'invalid_field', ...details.error });
      if (limited('signup:' + req.ip, 25)) return retry(req, res);
      const user = db
        .prepare(
          `INSERT INTO users (email,name,password_hash,lang) VALUES (?,?,?,?)
      ON CONFLICT(email) DO NOTHING RETURNING *`
        )
        .get(email, name, await hashPassword(password), req.lang || 'en');
      if (!user)
        return reply(
          req,
          res,
          409,
          'email_taken',
          'This email is already registered. Sign in instead.',
          'ეს ელფოსტა უკვე რეგისტრირებულია. შედით ანგარიშში.'
        );
      saveAnswers(db, 'user', user.id, details.answers);
      await sendLink(user, 'verify', next, user.lang);
      if (req.body?.newsletter === true) await optIn(user, next);
      if (!config.requireEmailVerification && byId.get(user.id)?.password_hash === user.password_hash)
        startSession(req, res, user.id);
      res.status(201).json({ user: publicUser(user), needsVerification: config.requireEmailVerification, next });
    })
  );

  app.get('/api/auth/verify', (req, res) => {
    const row = tokenFor.get(sha256(String(req.query.token || '')), 'verify', now());
    if (!row) return res.redirect('/signin?verified=invalid');
    revokeLinks.run(now(), row.user_id);
    db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ?').run(now(), row.user_id);
    startSession(req, res, row.user_id);
    const next = safeNext(row.return_to);
    res.redirect(next === '/account' ? '/account?verified=1' : next);
  });

  for (const [endpoint, purpose] of [
    ['resend-verification', 'verify'],
    ['forgot', 'reset'],
  ]) {
    app.post(
      '/api/auth/' + endpoint,
      wrap(async (req, res) => {
        const email = emailOf(req.body?.email);
        if (limited(purpose + ':' + req.ip, 30) || limited(purpose + ':' + email, 5)) return retry(req, res);
        const user = validEmail(email) && byEmail.get(email);
        if (user && (purpose === 'reset' || !user.email_verified_at))
          await sendLink(user, purpose, req.body?.next, req.lang || 'en');
        res.json({ ok: true });
      })
    );
  }

  app.post(
    '/api/auth/signin',
    wrap(async (req, res) => {
      const email = emailOf(req.body?.email);
      const password = String(req.body?.password || '');
      if (limited('signin:' + req.ip, 100) || limited('signin:' + req.ip + ':' + email)) return retry(req, res);
      const user = validEmail(email) && byEmail.get(email);
      if (
        !user ||
        password.length > 256 ||
        !(await checkPassword(password, user.password_hash)) ||
        byId.get(user.id)?.password_hash !== user.password_hash
      )
        return reply(
          req,
          res,
          401,
          'bad_credentials',
          'Check your email and password.',
          'შეამოწმეთ ელფოსტა და პაროლი.'
        );
      if (config.requireEmailVerification && !user.email_verified_at)
        return reply(
          req,
          res,
          403,
          'email_not_verified',
          'Confirm your email to sign in.',
          'შესასვლელად დაადასტურეთ ელფოსტა.'
        );
      // Without the "Keep me signed in" box everyone stays signed in, as before.
      const asked = getForm(db, 'signin').fields.some((f) => f.id === 'remember' && f.enabled);
      startSession(req, res, user.id, !asked || req.body?.remember === true);
      res.json({ user: publicUser(user), next: safeNext(req.body?.next) });
    })
  );

  app.post('/api/auth/signout', (req, res) => {
    if (req.cookies?.sid) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(req.cookies.sid));
    res.clearCookie('sid', cookieOptions);
    res.json({ ok: true });
  });

  app.post(
    '/api/auth/reset',
    wrap(async (req, res) => {
      const token = sha256(String(req.body?.token || ''));
      const password = String(req.body?.password || '');
      if (!tokenFor.get(token, 'reset', now())) return expired(req, res);
      if (password.length < 8 || password.length > 256) return weak(req, res);
      const hash = await hashPassword(password);
      // Check again after scrypt so two simultaneous submissions cannot both succeed.
      const row = tokenFor.get(token, 'reset', now());
      if (!row) return expired(req, res);
      revokeLinks.run(now(), row.user_id);
      db.prepare(
        `UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?`
      ).run(hash, now(), row.user_id);
      endSessions.run(row.user_id);
      startSession(req, res, row.user_id);
      res.json({ user: publicUser(byId.get(row.user_id)), next: safeNext(row.return_to) });
    })
  );

  const profile = (user) => ({ user: publicUser(user), newsletter: user ? hooks.subscribed(user.email) : false });
  app.get('/api/auth/me', (req, res) => res.json(profile(req.user)));
  app.patch(
    '/api/auth/profile',
    requireUser,
    wrap(async (req, res) => {
      const { name, newsletter, answers } = req.body || {};
      if (name !== undefined && (typeof name !== 'string' || name.length > 80))
        return reply(req, res, 400, 'invalid_name', 'Use up to 80 characters.', 'გამოიყენეთ მაქსიმუმ 80 სიმბოლო.');
      const details = answers === undefined ? { answers: [] } : collectAnswers(getForm(db, 'signup').fields, answers, req.lang);
      if (details.error) return res.status(400).json({ error: 'invalid_field', ...details.error });
      if (typeof newsletter === 'boolean' && newsletter !== hooks.subscribed(req.user.email)) {
        try {
          await hooks.preference(
            { ...req.user, name: cleanName(name ?? req.user.name), lang: req.lang },
            newsletter
          );
        } catch {
          return reply(
            req,
            res,
            502,
            'provider_error',
            'We couldn’t update the mailing list. Please try again.',
            'სიახლეების გამოწერის შეცვლა ვერ მოხერხდა. სცადეთ ხელახლა.'
          );
        }
      }
      db.prepare('UPDATE users SET name = ?, lang = ? WHERE id = ?').run(
        cleanName(name ?? req.user.name),
        req.lang || 'en',
        req.user.id
      );
      saveAnswers(db, 'user', req.user.id, details.answers);
      res.json(profile(byId.get(req.user.id)));
    })
  );

  app.post(
    '/api/auth/password',
    requireUser,
    wrap(async (req, res) => {
      const user = req.user;
      const current = String(req.body?.current || '');
      const password = String(req.body?.password || '');
      // Google accounts have no password yet. They set the first one through their mailbox.
      if (!user.password_hash)
        return reply(req, res, 409, 'no_password', 'Use the email link to set your first password.', 'პირველი პაროლის დასაყენებლად გამოიყენეთ ელფოსტის ბმული.');
      if (limited('password:' + user.id, 10)) return retry(req, res);
      if (current.length > 256 || !(await checkPassword(current, user.password_hash)))
        return reply(req, res, 400, 'wrong_password', 'Your current password isn’t right.', 'მიმდინარე პაროლი არასწორია.');
      if (password.length < 8 || password.length > 256) return weak(req, res);
      const hash = await hashPassword(password);
      // Only replace the password that was checked above.
      const changed = db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?').run(hash, user.id, user.password_hash);
      if (!changed.changes) return retry(req, res);
      revokeLinks.run(now(), user.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(user.id, sha256(req.cookies.sid));
      try {
        await sendEmail({ to: user.email, name: user.name, ...emails.password(user.name, req.lang || user.lang) });
      } catch (error) {
        console.error('[password email]', error.message);
      }
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/auth/google',
    wrap(async (req, res) => {
      if (!googleEnabled()) return res.redirect('/signin?google=unavailable');
      if (limited('google:' + req.ip, 50)) return res.redirect('/signin?google=failed');
      const client = googleClient();
      const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
      const state = secret();
      db.prepare('DELETE FROM google_logins WHERE expires_at <= ?').run(now());
      db.prepare(
        'INSERT INTO google_logins (state_hash,verifier,return_to,newsletter,expires_at) VALUES (?,?,?,?,?)'
      ).run(
        sha256(state),
        codeVerifier,
        safeNext(req.query.next),
        Number(req.query.newsletter === '1'),
        inHours(1 / 6)
      );
      res.cookie('google_state', state, { ...cookieOptions, maxAge: 600000 });
      res.redirect(
        client.generateAuthUrl({
          scope: ['openid', 'email', 'profile'],
          prompt: 'select_account',
          hl: req.lang,
          state,
          nonce: sha256(state),
          code_challenge: codeChallenge,
          code_challenge_method: 'S256',
        })
      );
    })
  );

  app.get(
    '/api/auth/google/callback',
    wrap(async (req, res) => {
      const { state, code } = req.query;
      if (!googleEnabled() || !state || state !== req.cookies?.google_state)
        return res.redirect('/signin?google=failed');
      res.clearCookie('google_state', cookieOptions);
      const login = db
        .prepare('DELETE FROM google_logins WHERE state_hash = ? AND expires_at > ? RETURNING *')
        .get(sha256(state), now());
      const fail = (reason) =>
        res.redirect('/signin?' + new URLSearchParams({ google: reason, next: safeNext(login?.return_to) }));
      if (!login || typeof code !== 'string') return fail('failed');
      let claims;
      try {
        const client = googleClient();
        const { tokens } = await client.getToken({ code, codeVerifier: login.verifier });
        const ticket = await client.verifyIdToken({
          idToken: tokens.id_token,
          audience: process.env.GOOGLE_CLIENT_ID.trim(),
        });
        claims = ticket.getPayload();
      } catch {
        return fail('failed');
      }
      const email = emailOf(claims?.email);
      if (!claims?.sub || claims.nonce !== sha256(state) || claims.email_verified !== true || !validEmail(email))
        return fail('failed');
      // Only link addresses for which Google controls the mailbox, using sub as the persistent identity.
      const linked = db.prepare('SELECT * FROM users WHERE google_sub = ?').get(claims.sub);
      if (!linked && !email.endsWith('@gmail.com') && !claims.hd) return fail('email');
      if (linked && linked.email !== email) return fail('email');
      let user = linked || byEmail.get(email);
      if (!user) {
        user = db
          .prepare(
            `INSERT INTO users (email,name,password_hash,lang,email_verified_at,google_sub)
        VALUES (?,?,'',?,?,?) RETURNING *`
          )
          .get(email, cleanName(claims.name), req.lang || 'en', now(), claims.sub);
        if (login.newsletter) await optIn(user, login.return_to);
      } else if (!linked) {
        if (user.google_sub) return fail('email');
        // A pre-existing unverified registration must not leave a password or session in another person's hands.
        if (!user.email_verified_at) {
          revokeLinks.run(now(), user.id);
          endSessions.run(user.id);
          db.prepare("UPDATE users SET password_hash = '', name = ? WHERE id = ?").run(
            cleanName(claims.name),
            user.id
          );
        }
        db.prepare(
          'UPDATE users SET email_verified_at = COALESCE(email_verified_at,?), google_sub = ? WHERE id = ?'
        ).run(now(), claims.sub, user.id);
      }
      startSession(req, res, user.id);
      res.redirect(login.return_to);
    })
  );
}

export function requireAdmin(req, res, next) {
  if (!req.user) return requireUser(req, res, next);
  if (!isAdmin(req.user))
    return reply(
      req,
      res,
      403,
      'admin_only',
      'An admin account is required.',
      'საჭიროა ადმინისტრატორის ანგარიში.'
    );
  next();
}

export function requireUser(req, res, next) {
  if (!req.user)
    return reply(req, res, 401, 'signin_required', 'Sign in to continue.', 'გასაგრძელებლად შედით ანგარიშში.');
  next();
}
