import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(process.cwd(), '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = (k, d = '') => (process.env[k] ?? d).trim();
const bool = (k, d) => (process.env[k] == null ? d : /^(1|true|yes)$/i.test(process.env[k].trim()));

export const config = {
  port: Number(env('PORT', '3000')),
  baseUrl: env('BASE_URL', 'http://localhost:3000').replace(/\/$/, ''),
  production: env('NODE_ENV') === 'production',
  sessionSecret: env('SESSION_SECRET', 'dev-only-secret'),
  databasePath: env('DATABASE_PATH', './data/elizbar.sqlite'),
  requireEmailVerification: bool('REQUIRE_EMAIL_VERIFICATION', true),
  currency: env('CURRENCY', 'USD').toUpperCase(),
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
    apiBase: env('PAYPAL_ENV', 'sandbox') === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
  },
  // Georgian bank card gateway (Bank of Georgia or TBC). Off until there is a merchant account and keys.
  bankCard: {
    provider: env('BANK_CARD_PROVIDER').toLowerCase(), // '' | 'bog' | 'tbc'
    clientId: env('BANK_CARD_CLIENT_ID'),
    clientSecret: env('BANK_CARD_CLIENT_SECRET'),
    apiKey: env('BANK_CARD_API_KEY'), // TBC only
  },
  // DEMO value: 42 characters like a real address, but with letters that are not hex, so no wallet will accept it.
  // Put Elizbar's real address in USDT_BEP20_ADDRESS; the address and its QR code both come from this one value.
  crypto: { usdtBep20Address: env('USDT_BEP20_ADDRESS', '0xDEMOxPLACEHOLDERxNOTxAxREALxADDRESSxxxx') },
  adminEmails: env('ADMIN_EMAILS').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean),
  brevoNewsletterListId: Number(env('BREVO_NEWSLETTER_LIST_ID', '0')) || null,
};

if (config.production) {
  const weak = (s) => !s || s.length < 32 || s.startsWith('replace-');
  if (weak(config.sessionSecret)) throw new Error('SESSION_SECRET must be a long random string in production');
  if (config.stripe.secretKey.startsWith('sk_test_')) console.warn('[config] Stripe is in TEST mode in production');
}
