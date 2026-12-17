import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(process.cwd(), '.env');
if (process.env.STATIC_EXPORT !== '1' && existsSync(envFile)) process.loadEnvFile(envFile);

const env = (k, d = '') => (process.env[k] ?? d).trim();
const bool = (k, d) => (process.env[k] == null ? d : /^(1|true|yes)$/i.test(process.env[k].trim()));

export const config = {
  port: Number(env('PORT', '3000')),
  baseUrl: env('BASE_URL', 'http://localhost:3000').replace(/\/$/, ''),
  production: env('NODE_ENV') === 'production',
  sessionSecret: env('SESSION_SECRET', 'dev-only-secret'),
  databasePath: env('DATABASE_PATH', './data/elizbar.sqlite'),
  preplySync: bool('PREPLY_SYNC', true),
  requireEmailVerification: bool('REQUIRE_EMAIL_VERIFICATION', true),
  currency: 'USD',
  brevo: {
    apiKey: env('BREVO_API_KEY'),
    fromEmail: env('MAIL_FROM_EMAIL', 'hello@example.com'),
    fromName: env('MAIL_FROM_NAME', 'Elizbar'),
    adminEmail: env('ADMIN_EMAIL'),
  },
  stripe: { secretKey: env('STRIPE_SECRET_KEY'), webhookSecret: env('STRIPE_WEBHOOK_SECRET') },
  paypal: {
    clientId: env('PAYPAL_CLIENT_ID'),
    clientSecret: env('PAYPAL_CLIENT_SECRET'),
    apiBase:
      env('PAYPAL_ENV', 'sandbox') === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
  },
  crypto: { usdtBep20Address: env('USDT_BEP20_ADDRESS', '0x962c965757cdc061a215a658fa54a6054f069324') },
  adminEmails: env('ADMIN_EMAILS')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  brevoNewsletterListId: Number(env('BREVO_NEWSLETTER_LIST_ID', '0')) || null,
};

if (config.production) {
  const weak = (s) => !s || s.length < 32 || s.startsWith('replace-');
  if (weak(config.sessionSecret)) throw new Error('SESSION_SECRET must be a long random string in production');
  if (!config.brevo.apiKey || config.brevo.fromEmail.endsWith('@example.com'))
    throw new Error('Configure Brevo and a verified sender in production');
  if (!config.baseUrl.startsWith('https://')) throw new Error('Set an HTTPS BASE_URL in production');
  if (config.stripe.secretKey.startsWith('sk_test_'))
    console.warn('[config] Stripe is in TEST mode in production');
}
