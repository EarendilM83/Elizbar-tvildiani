import { mkdirSync, writeFileSync } from 'node:fs';
import { config } from './config.js';
import { fill, template } from './content/emails.js';

export const devOutbox = [];

export function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}

const ours = (line) => line.startsWith(config.baseUrl + '/') && !/\s/.test(line);

// Inline styles and tables keep the layout intact in Gmail, Outlook and Apple Mail.
// The first link of a message is its button. Later ones, such as unsubscribe, stay small.
export function letter({ subject, text, button = '', lang = 'en', frame }) {
  const { header, footer } = frame || template('frame', lang);
  const font = "Arial,'Noto Sans Georgian',sans-serif";
  let pressed = !button;
  const blocks = text.split(/\n{2,}/).map((block) => {
    const lines = block.split('\n').map((line) => {
      const safe = escapeHtml(line);
      if (!ours(line)) return safe;
      if (!pressed) {
        pressed = true;
        return `<a href="${safe}" style="display:inline-block;background:#233eff;color:#ffffff;text-decoration:none;font-weight:bold;border-radius:8px;padding:13px 22px">${escapeHtml(button)}</a>`;
      }
      return `<a href="${safe}" style="color:#5d606c;font-size:13px;word-break:break-all">${safe}</a>`;
    });
    return `<p style="margin:0 0 18px">${lines.join('<br>')}</p>`;
  });
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:#f5f4f0;color:#16171d;font:16px/1.6 ${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:14px;text-align:left">
<tr><td style="padding:22px 30px;border-bottom:1px solid #e6e6ea;font:bold 19px Georgia,'Noto Serif Georgian',serif">${escapeHtml(header)}</td></tr>
<tr><td style="padding:28px 30px 12px;font:16px/1.6 ${font}"><h1 style="margin:0 0 20px;font:normal 28px/1.3 Georgia,'Noto Serif Georgian',serif">${escapeHtml(subject)}</h1>
${blocks.join('\n')}</td></tr>
${footer ? `<tr><td style="padding:16px 30px 24px;border-top:1px solid #e6e6ea;color:#5d606c;font:13px/1.5 ${font}">${escapeHtml(footer).replaceAll('\n', '<br>')}</td></tr>` : ''}
</table></td></tr></table></body></html>`;
}

// Turn an editable template into a message.
export function compose(id, lang, values) {
  const side = lang === 'ka' ? 'ka' : 'en';
  const { subject, button, body } = template(id, side);
  // Anyone can register with someone else’s address. Don’t deliver a link disguised as a name.
  if (/https?:|www\.|\//i.test(values.name || '')) values = { ...values, name: '' };
  return { subject: fill(subject, values).replace(/\s+/g, ' '), text: fill(body, values), button, lang: side };
}

export async function sendEmail({ to, name = '', subject, text, html, button, lang }) {
  html ||= letter({ subject, text, button, lang });
  if (!config.brevo.apiKey || process.env.NODE_ENV === 'test') {
    if (config.production) throw new Error('Email delivery is not configured');
    devOutbox.push({ to, subject, text, html });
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
                msg.html.replace(/^[^]*?<body/, '<div').replace(/<\/body>[^]*$/, '</div>') +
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
      htmlContent: html,
    }),
  });
  if (!response.ok) throw new Error(`Email delivery failed (${response.status})`);
  return response.json();
}

// Ask Brevo what is ready. Nothing here changes the Brevo account.
export async function brevoStatus(request = fetch) {
  const state = { key: !!config.brevo.apiKey, sender: null, list: null, error: null };
  if (!state.key) return state;
  const ask = async (path) => {
    const response = await request('https://api.brevo.com/v3' + path, {
      signal: AbortSignal.timeout(8000),
      headers: { 'api-key': config.brevo.apiKey, accept: 'application/json' },
    });
    if (!response.ok) throw Object.assign(new Error('Brevo ' + response.status), { status: response.status });
    return response.json();
  };
  try {
    const { senders = [] } = await ask('/senders');
    state.sender = senders.some((s) => s.active && s.email?.toLowerCase() === config.brevo.fromEmail.toLowerCase());
    if (config.brevoNewsletterListId) {
      try {
        state.list = (await ask('/contacts/lists/' + config.brevoNewsletterListId)).name || true;
      } catch (error) {
        if (error.status !== 404) throw error;
        state.list = false;
      }
    }
  } catch (error) {
    state.error = error.status === 401 ? 'key' : 'unreachable';
  }
  return state;
}

export const emails = {
  verify: (name, link, lang) => compose('verify', lang, { name, link }),
  reset: (name, link, lang) => compose('reset', lang, { name, link }),
  password: (name, lang) => compose('password', lang, { name, link: config.baseUrl + '/forgot?lang=' + (lang === 'ka' ? 'ka' : 'en') }),
  receipt: (order, lang, name = '') =>
    compose('receipt', lang, {
      name,
      webinars: order.product_name,
      amount: `${(order.amount_cents / 100).toFixed(2)} ${order.currency}`,
      order: order.id,
      link: config.baseUrl + '/account/history',
    }),
  // A safety checklist for the site's own administrators. Kept out of the editor on purpose.
  cryptoReported: (order, user) => ({
    subject: 'USDT payment awaiting review',
    text: `${user.email} reported a USDT (BEP20) payment for ${order.product_name}.\nOrder ${order.id}\nAmount ${(order.amount_cents / 100).toFixed(2)} USDT\nTransaction hash ${order.provider_ref}\nDestination ${order.walletAddress}\n\nA transaction hash is public. Independently verify that the buyer controls the sender address. Check the BEP20 token contract, destination, amount and finality before granting access.`,
  }),
};
