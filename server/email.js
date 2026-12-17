import { mkdirSync, writeFileSync } from 'node:fs';
import { config } from './config.js';

export const devOutbox = [];

export function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}

// Links are added only to lines containing an absolute URL on this site.
function letter(subject, text) {
  const lines = text.split('\n').map((line) => {
    const safe = escapeHtml(line);
    return line.startsWith(config.baseUrl + '/') && !/\s/.test(line)
      ? `<a style="color:#2345c0;word-break:break-all" href="${safe}">${safe}</a>`
      : safe;
  });
  return `<div style="margin:auto;max-width:540px;padding:32px 20px;color:#161926;font:16px/1.6 Arial,sans-serif">
    <div style="border-bottom:1px solid #ddd;padding-bottom:20px;font:bold 20px Georgia,serif">Elizbar Tvildiani</div>
    <h1 style="font:normal 30px/1.25 Georgia,serif">${escapeHtml(subject)}</h1>
    <p>${lines.join('<br>')}</p></div>`;
}

export async function sendEmail({ to, name = '', subject, text, html }) {
  if (!config.brevo.apiKey || process.env.NODE_ENV === 'test') {
    if (config.production) throw new Error('Email delivery is not configured');
    devOutbox.push({ to, subject, text });
    if (devOutbox.length > 50) devOutbox.shift();
    if (process.env.NODE_ENV === 'development' && config.databasePath !== ':memory:') {
      // The local mailbox is outside public/. Never expose reset or verification links via HTTP.
      mkdirSync('data/mail', { recursive: true, mode: 0o700 });
      writeFileSync(
        'data/mail/latest.html',
        '<!doctype html><meta charset="utf-8"><title>Local mail · Elizbar</title>' +
          devOutbox
            .slice()
            .reverse()
            .map(
              (msg) =>
                '<article style="font-family:system-ui, sans-serif;max-width:640px;margin:32px auto">' +
                '<header>To ' +
                escapeHtml(msg.to) +
                '</header>' +
                letter(msg.subject, msg.text) +
                '</article><hr>'
            )
            .join(''),
        { mode: 0o600 }
      );
    }
    if (process.env.NODE_ENV !== 'test') console.log(`\n[email:dev] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return { dev: true };
  }
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: { 'api-key': config.brevo.apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: config.brevo.fromEmail, name: config.brevo.fromName },
      to: [{ email: to, name: name || undefined }],
      subject,
      textContent: text,
      htmlContent: html || letter(subject, text),
    }),
  });
  if (!response.ok) throw new Error(`Email delivery failed (${response.status})`);
  return response.json();
}

const hello = (name, ka) => (ka ? 'გამარჯობა' : 'Hello') + (name ? ', ' + name : '') + '!\n\n';
export const emails = {
  verify(name, link, lang) {
    const ka = lang === 'ka';
    return {
      subject: ka ? 'დაადასტურეთ ელფოსტა' : 'Confirm your email',
      text:
        hello(name, ka) +
        (ka
          ? `რეგისტრაციის დასასრულებლად დაადასტურეთ ელფოსტა ამ ბმულით. ბმული მოქმედებს 24 საათის განმავლობაში.\n${link}\n\nთუ რეგისტრაცია თქვენ არ დაგიწყიათ, უგულებელყავით ეს წერილი.\n\nელიზბარი`
          : `Use this link to finish setting up your account. It works for 24 hours.\n${link}\n\nIf you didn't sign up, you can ignore this email.\n\nElizbar`),
    };
  },
  reset(name, link, lang) {
    const ka = lang === 'ka';
    return {
      subject: ka ? 'პაროლის აღდგენა' : 'Reset your password',
      text:
        hello(name, ka) +
        (ka
          ? `ახალი პაროლის შესაქმნელად მიჰყევით ბმულს ერთი საათის განმავლობაში.\n${link}\n\nთუ პაროლის აღდგენა თქვენ არ მოგითხოვიათ, უგულებელყავით ეს წერილი.\n\nელიზბარი`
          : `Use this link within the next hour to choose a new password.\n${link}\n\nIf you didn't request this, you can ignore this email. Your password will stay the same.\n\nElizbar`),
    };
  },
  receipt(order, lang) {
    const price = `${(order.amount_cents / 100).toFixed(2)} ${order.currency}`;
    const link = config.baseUrl + '/account/history';
    return lang === 'ka'
      ? {
          subject: 'გადახდა დადასტურებულია',
          text: `გმადლობთ!\n\n${order.product_name}\nგადახდილი თანხა — ${price}\nშეკვეთა — ${order.id}\n\nშეკვეთის დეტალები\n${link}\n\nელიზბარი`,
        }
      : {
          subject: 'Payment received',
          text: `Thank you for joining!\n\n${order.product_name}\nPaid in full · ${price}\nOrder ${order.id}\n\nView your purchase history\n${link}\n\nElizbar`,
        };
  },
  cryptoReported: (order, user) => ({
    subject: 'USDT payment awaiting review',
    text: `${user.email} reported a USDT (BEP20) payment for ${order.product_name}.\nOrder ${order.id}\nAmount ${(order.amount_cents / 100).toFixed(2)} USDT\nTransaction hash ${order.provider_ref}\nDestination ${order.walletAddress}\n\nA transaction hash is public. Independently verify that the buyer controls the sender address. Check the BEP20 token contract, destination, amount and finality before granting access.`,
  }),
};
