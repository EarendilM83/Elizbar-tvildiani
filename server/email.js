import { config } from './config.js';

// Last emails "sent" while Brevo is not configured (used by tests and local dev).
export const devOutbox = [];

export async function sendEmail({ to, name = '', subject, text, html }) {
  if (!config.brevo.apiKey) {
    devOutbox.push({ to, subject, text });
    if (devOutbox.length > 50) devOutbox.shift();
    if (process.env.NODE_ENV !== 'test') console.log(`\n[email:dev] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return { dev: true };
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': config.brevo.apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: config.brevo.fromEmail, name: config.brevo.fromName },
      to: [{ email: to, name: name || undefined }],
      subject,
      textContent: text,
      htmlContent: html || `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`,
    }),
  });
  if (!res.ok) throw new Error(`Brevo error ${res.status}: ${await res.text()}`);
  return res.json();
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export const emails = {
  verify: (name, link) => ({
    subject: 'Confirm your email',
    text: `Hi${name ? ' ' + name : ''},\n\nConfirm your email to finish creating your account:\n${link}\n\nThe link works for 24 hours. If you didn't sign up, you can ignore this email.\n\nElizbar`,
  }),
  reset: (name, link) => ({
    subject: 'Reset your password',
    text: `Hi${name ? ' ' + name : ''},\n\nSomeone asked to reset the password for your account. To choose a new password, open:\n${link}\n\nThe link works for 1 hour. If it wasn't you, you can ignore this email and your password stays the same.\n\nElizbar`,
  }),
  receipt: (order) => ({
    subject: `Payment received: ${order.product_name}`,
    text: `Thank you. Your payment for "${order.product_name}" (${(order.amount_cents / 100).toFixed(2)} ${order.currency}) is confirmed.\nOrder: ${order.id}\n\nElizbar`,
  }),
  cryptoReported: (order, user) => ({
    subject: `USDT payment to check: ${order.product_name}`,
    text: `${user.email} reports a USDT (BEP20) payment.\nOrder: ${order.id}\nAmount: ${(order.amount_cents / 100).toFixed(2)} USDT\nTx hash: ${order.provider_ref}\nCheck it on bscscan.com, then mark the order paid in the admin page.`,
  }),
};
