import express from 'express';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { config } from './config.js';
import { openDb } from './db.js';
import { authRoutes, requireAdmin } from './auth.js';
import { orderRoutes } from './orders.js';
import { newsletterRoutes } from './newsletter.js';
import { cmsRoutes } from './cms.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Small cookie reader, so we need no extra package.
function cookies(req, _res, next) {
  req.cookies = Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter(([k]) => k).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  next();
}

export function createApp({ db = openDb() } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(cookies);
  app.use((req, res, next) => { // Stripe webhook needs the raw body
    if (req.path === '/api/webhooks/stripe') return next();
    express.json({ limit: '1mb' })(req, res, next);
  });
  app.use((_req, res, next) => { res.set({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'SAMEORIGIN' }); next(); });

  const hooks = {};
  authRoutes(app, db, { onSignup: (user) => hooks.onSignup(user) }); // first: it reads the sign-in cookie for every route after it
  Object.assign(hooks, newsletterRoutes(app, db));
  orderRoutes(app, db);
  cmsRoutes(app, db, { requireAdmin });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));
  app.use(express.static(join(root, 'public'), { extensions: ['html'] }));
  app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: 'server_error' }); });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createApp().listen(config.port, () => console.log(`Elizbar site on ${config.baseUrl} (port ${config.port})`));
}
