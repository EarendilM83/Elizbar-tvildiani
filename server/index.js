import express from 'express';
import compression from 'compression';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { config } from './config.js';
import { openDb } from './db.js';
import { authRoutes, isAdmin } from './auth.js';
import { orderRoutes } from './orders.js';
import { newsletterRoutes } from './newsletter.js';
import { layout, translator } from './ui.js';
import { accountPages } from './account-pages.js';
import { dashboardPages } from './dashboard.js';
import { adminPages } from './admin/index.js';
import { loadContent } from './content/index.js';
import { uploadName, uploadsDir } from './content/media.js';
import { publicPages } from './pages.js';
import { checkoutPages } from './checkout.js';
import { startReminders } from './reminders.js';
import { createReviewFeed } from './preply.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export function createApp({ db = openDb(), feed = createReviewFeed(db) } = {}) {
  loadContent(db);
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
    });
    next();
  });
  // Compress public text assets only. Keep account, API and payment responses out of this path.
  app.get(/^\/(?:[\w-]+\.(?:css|js|svg)|media\/[\w/-]+\.(?:svg|json))$/, compression());
  app.get('/gsap.js', (_req, res) => res.sendFile(join(root, 'node_modules/gsap/dist/gsap.min.js')));
  app.use(express.static(join(root, 'public'), { index: false, maxAge: config.production ? '1h' : 0 }));
  for (const font of ['dm-sans', 'newsreader', 'noto-sans-georgian', 'noto-serif-georgian']) {
    app.use(
      '/fonts/' + font,
      express.static(join(root, 'node_modules', '@fontsource-variable', font, 'files'), { maxAge: '7d' })
    );
  }
  // Names are content hashes and only checked raster images are stored, so these can be cached for good.
  app.get('/uploads/:name', (req, res) => {
    if (!uploadName.test(req.params.name)) return res.sendStatus(404);
    res.set({ 'Content-Security-Policy': "default-src 'none'", 'Cross-Origin-Resource-Policy': 'same-origin' });
    res.sendFile(join(uploadsDir(), req.params.name), { maxAge: '365d', immutable: true, dotfiles: 'allow' }, (error) => {
      if (error && !res.headersSent) res.sendStatus(404);
    });
  });
  const parse = express.json({ limit: '24kb' });
  // A webinar or a form holds two languages. Georgian takes three bytes a letter.
  const parseLarge = express.json({ limit: '300kb' });
  const parseImage = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], limit: '12mb' });
  // Include redirects and non-HTML responses that have no robots meta element.
  app.use(
    ['/api', '/account', '/admin', '/signin', '/signup', '/forgot', '/reset', '/unsubscribe',
      '/checkout', '/success', '/terms', '/privacy'],
    (_req, res, next) => {
      res.set('X-Robots-Tag', 'noindex, nofollow');
      next();
    }
  );
  app.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    req.cookies = Object.fromEntries(
      (req.headers.cookie || '')
        .split(';')
        .map((c) => c.trim().split('='))
        .filter(([k]) => k)
        .map(([k, ...v]) => {
          try {
            return [k, decodeURIComponent(v.join('='))];
          } catch {
            return [k, ''];
          }
        })
    );
    const lang = ['en', 'ka'].includes(req.query.lang) ? req.query.lang : req.cookies.lang;
    req.lang = lang === 'ka' ? 'ka' : 'en';
    res.vary('Cookie');
    if (req.query.lang === req.lang && req.method === 'GET' && req.query.preview !== '1')
      res.cookie('lang', req.lang, { sameSite: 'lax', secure: config.production, maxAge: 365 * 86400000 });
    if (req.path === '/api/webhooks/stripe' || req.path === '/api/webhooks/paypal') return next();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin');
      if (
        req.get('sec-fetch-site') === 'cross-site' ||
        (origin &&
          origin !== new URL(config.baseUrl).origin &&
          (config.production || origin !== req.protocol + '://' + req.get('host')))
      )
        return res.status(403).json({ error: 'origin' });
      // Only an administrator’s browser gets as far as reading an image. See the guard in admin/index.js.
      if (req.path === '/admin/api/images' && req.is('image/*')) return next();
      if ((req.get('transfer-encoding') || Number(req.get('content-length')) > 0) && !req.is('application/json'))
        return res.status(415).json({ error: 'json_required' });
    }
    (req.path.startsWith('/admin/api/') ? parseLarge : parse)(req, res, next);
  });

  const hooks = {};
  authRoutes(app, db, hooks);
  // The back office shows the real pages in a frame. No one else may frame the site.
  app.use((req, res, next) => {
    if (req.query.preview === '1' && isAdmin(req.user)) {
      req.preview = true;
      res.set('X-Frame-Options', 'SAMEORIGIN');
    }
    next();
  });
  Object.assign(hooks, newsletterRoutes(app, db));
  orderRoutes(app, db);
  publicPages(app, db, feed);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));
  accountPages(app, db);
  dashboardPages(app, db);
  adminPages(app, db, { parseImage });
  checkoutPages(app, db);
  app.use((req, res) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    const t = translator(req.lang);
    const title = t('Page not found', 'გვერდი ვერ მოიძებნა');
    res
      .status(404)
      .send(
        layout(req, {
          title,
          body: `<div class="container missing"><h1>${title}</h1><a class="btn btn-primary" href="/">${t('Go home', 'მთავარზე დაბრუნება')}</a></div>`,
        })
      );
  });
  app.use((err, _req, res, _next) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'invalid_request' });
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = openDb();
  const feed = createReviewFeed(db);
  createApp({ db, feed }).listen(config.port, () => {
    console.log(`Elizbar • ${config.baseUrl}`);
    if (config.preplySync) feed.start();
    startReminders(db);
  });
}
