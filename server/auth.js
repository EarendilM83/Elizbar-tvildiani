import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';
import { sendEmail, emails } from './email.js';

const scrypt = promisify(_scrypt);
const COOKIE = 'sid';
const SESSION_DAYS = 30;
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const now = () => new Date().toISOString();
const inHours = (h) => new Date(Date.now() + h * 3600e3).toISOString();

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
export async function checkPassword(pw, stored) {
  const [, saltHex, keyHex] = String(stored).split('$');
  if (!saltHex || !keyHex) return false;
  const key = await scrypt(pw, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(keyHex, 'hex');
  return want.length === key.length && timingSafeEqual(want, key);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isAdmin = (u) => !!u && !!u.email_verified_at && config.adminEmails.includes(String(u.email).toLowerCase());
const publicUser = (u) => u && { id: u.id, email: u.email, name: u.name, emailVerified: !!u.email_verified_at, isAdmin: isAdmin(u) };

// Simple in-memory limit on sign-in tries: 10 per 15 minutes per email+IP.
const tries = new Map();
function limited(key) {
  const t = Date.now(), win = 15 * 60e3;
  const list = (tries.get(key) || []).filter((x) => t - x < win);
  list.push(t); tries.set(key, list);
  return list.length > 10;
}

export function authRoutes(app, db, { onSignup } = {}) {
  const q = {
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    userById: db.prepare('SELECT * FROM users WHERE id = ?'),
    insertUser: db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)'),
    insertToken: db.prepare('INSERT INTO email_tokens (token_hash, user_id, purpose, expires_at) VALUES (?, ?, ?, ?)'),
    getToken: db.prepare('SELECT * FROM email_tokens WHERE token_hash = ? AND purpose = ?'),
    useToken: db.prepare('UPDATE email_tokens SET used_at = ? WHERE token_hash = ?'),
    verifyUser: db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ? AND email_verified_at IS NULL'),
    insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    getSession: db.prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?'),
    delSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    delUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    setPassword: db.prepare('UPDATE users SET password_hash = ? WHERE id = ?'),
    verifyIfNot: db.prepare('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?'),
  };

  async function sendVerification(user) {
    const token = randomBytes(32).toString('base64url');
    q.insertToken.run(sha256(token), user.id, 'verify', inHours(24));
    const link = `${config.baseUrl}/api/auth/verify?token=${token}`;
    await sendEmail({ to: user.email, name: user.name, ...emails.verify(user.name, link) });
  }

  function startSession(res, userId) {
    const token = randomBytes(32).toString('base64url');
    q.insertSession.run(sha256(token), userId, inHours(24 * SESSION_DAYS));
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.production, maxAge: SESSION_DAYS * 864e5, path: '/' });
  }

  // Attach req.user on every request
  app.use((req, _res, next) => {
    const token = req.cookies?.[COOKIE];
    if (token) {
      const s = q.getSession.get(sha256(token), now());
      if (s) req.user = q.userById.get(s.user_id);
    }
    next();
  });

  app.post('/api/auth/signup', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const password = String(req.body?.password || '');
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'invalid_email', message: 'Enter a valid email address.' });
    if (password.length < 8) return res.status(400).json({ error: 'weak_password', message: 'Use at least 8 characters.' });
    if (q.userByEmail.get(email)) return res.status(409).json({ error: 'email_taken', message: 'An account with this email already exists. Sign in instead.' });
    const { lastInsertRowid } = q.insertUser.run(email, name, await hashPassword(password));
    const user = q.userById.get(Number(lastInsertRowid));
    try { await sendVerification(user); } catch (e) { console.error('[signup] email failed', e.message); }
    if (req.body?.newsletter && onSignup) { try { await onSignup(user); } catch (e) { console.error('[signup] newsletter failed', e.message); } }
    if (!config.requireEmailVerification) startSession(res, user.id);
    res.status(201).json({ user: publicUser(user), needsVerification: config.requireEmailVerification });
  });

  app.get('/api/auth/verify', (req, res) => {
    const token = String(req.query.token || '');
    const row = token && q.getToken.get(sha256(token), 'verify');
    if (!row || row.used_at || row.expires_at < now()) return res.redirect('/signin.html?verified=invalid');
    q.useToken.run(now(), row.token_hash);
    q.verifyUser.run(now(), row.user_id);
    startSession(res, row.user_id);
    res.redirect('/account.html?verified=1');
  });

  app.post('/api/auth/resend-verification', async (req, res) => {
    const user = q.userByEmail.get(String(req.body?.email || '').trim().toLowerCase());
    if (user && !user.email_verified_at) { try { await sendVerification(user); } catch (e) { console.error(e.message); } }
    res.json({ ok: true }); // same answer either way, so it can't be used to check who has an account
  });

  app.post('/api/auth/signin', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (limited(`${email}|${req.ip}`)) return res.status(429).json({ error: 'too_many_tries', message: 'Too many tries. Wait 15 minutes and try again.' });
    const user = q.userByEmail.get(email);
    if (!user || !(await checkPassword(password, user.password_hash)))
      return res.status(401).json({ error: 'bad_credentials', message: 'Email or password is wrong.' });
    if (config.requireEmailVerification && !user.email_verified_at)
      return res.status(403).json({ error: 'email_not_verified', message: 'Confirm your email first. We can send the link again.' });
    startSession(res, user.id);
    res.json({ user: publicUser(user) });
  });

  app.post('/api/auth/signout', (req, res) => {
    const token = req.cookies?.[COOKIE];
    if (token) q.delSession.run(sha256(token));
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  // Password reset by email (Brevo). Same answer whether or not the account exists.
  app.post('/api/auth/forgot', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (limited(`forgot|${email}|${req.ip}`)) return res.status(429).json({ error: 'too_many_tries', message: 'Too many tries. Wait 15 minutes and try again.' });
    const user = q.userByEmail.get(email);
    if (user) {
      const token = randomBytes(32).toString('base64url');
      q.insertToken.run(sha256(token), user.id, 'reset', inHours(1));
      const link = `${config.baseUrl}/reset.html?token=${token}`;
      try { await sendEmail({ to: user.email, name: user.name, ...emails.reset(user.name, link) }); } catch (e) { console.error('[forgot] email failed', e.message); }
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/reset', async (req, res) => {
    const token = String(req.body?.token || '');
    const password = String(req.body?.password || '');
    const row = token && q.getToken.get(sha256(token), 'reset');
    if (!row || row.used_at || row.expires_at < now()) return res.status(400).json({ error: 'invalid_token', message: 'This reset link has expired. Ask for a new one.' });
    if (password.length < 8) return res.status(400).json({ error: 'weak_password', message: 'Use at least 8 characters.' });
    q.useToken.run(now(), row.token_hash);
    q.setPassword.run(await hashPassword(password), row.user_id);
    q.verifyIfNot.run(now(), row.user_id); // the link reached their inbox, so the email is confirmed
    q.delUserSessions.run(row.user_id);     // sign out everywhere else
    startSession(res, row.user_id);
    res.json({ user: publicUser(q.userById.get(row.user_id)) });
  });

  app.get('/api/auth/me', (req, res) => res.json({ user: publicUser(req.user) || null }));
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'signin_required', message: 'Sign in to continue.' });
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'admin_only', message: 'This needs an admin account.' });
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'signin_required', message: 'Sign in to continue.' });
  next();
}
