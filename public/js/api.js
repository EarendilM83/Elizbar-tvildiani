// Everything the pages need from the server, in one place. A new UI can keep using this file as is.
export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.message || data.error || `Error ${r.status}`), { status: r.status, data });
  return data;
}
export const auth = {
  me: () => api('/api/auth/me').then((d) => d.user),
  signup: (b) => api('/api/auth/signup', { method: 'POST', body: b }),
  signin: (b) => api('/api/auth/signin', { method: 'POST', body: b }),
  signout: () => api('/api/auth/signout', { method: 'POST' }),
  resend: (email) => api('/api/auth/resend-verification', { method: 'POST', body: { email } }),
  forgot: (email) => api('/api/auth/forgot', { method: 'POST', body: { email } }),
  reset: (token, password) => api('/api/auth/reset', { method: 'POST', body: { token, password } }),
};
export const content = {
  settings: () => api('/api/content/settings').then((d) => d.settings),
  banners: () => api('/api/content/banners').then((d) => d.items),
  webinars: () => api('/api/content/webinars').then((d) => d.items),
  webinar: (slug) => api(`/api/content/webinars/${encodeURIComponent(slug)}`).then((d) => d.item),
  posts: () => api('/api/content/posts').then((d) => d.items),
  post: (slug) => api(`/api/content/posts/${encodeURIComponent(slug)}`).then((d) => d.item),
  page: (slug) => api(`/api/content/pages/${encodeURIComponent(slug)}`).then((d) => d.item),
};
export const shop = {
  products: () => api('/api/products'),
  methods: () => api('/api/payments/methods').then((d) => d.methods),
  order: (productId, provider) => api('/api/orders', { method: 'POST', body: { productId, provider } }),
  orders: () => api('/api/orders').then((d) => d.items),
  get: (id) => api(`/api/orders/${encodeURIComponent(id)}`).then((d) => d.order),
  cryptoTx: (id, txHash) => api(`/api/orders/${encodeURIComponent(id)}/crypto-tx`, { method: 'POST', body: { txHash } }),
};
export const newsletter = { subscribe: (email, name) => api('/api/newsletter/subscribe', { method: 'POST', body: { email, name } }) };

export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const money = (n, cur = 'USD') => new Intl.NumberFormat('en', { style: 'currency', currency: cur }).format(n);
export const params = new URLSearchParams(location.search);
export function msg(el, text, kind = 'err') { el.textContent = text || ''; el.className = `msg ${kind}`; }

// Tiny, safe Markdown: text is escaped first, then **bold**, *italic*, # headings, - lists, [links](https://...).
export function md(src) {
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener" target="_blank">$1</a>');
  return String(src || '').split(/\n{2,}/).map((b) => {
    const h = /^(#{1,3})\s+(.*)$/.exec(b); if (h) return `<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`;
    if (/^- /m.test(b)) return '<ul>' + b.split('\n').filter((l) => l.startsWith('- ')).map((l) => `<li>${inline(l.slice(2))}</li>`).join('') + '</ul>';
    return `<p>${inline(b).replace(/\n/g, '<br>')}</p>`;
  }).join('');
}
export function renderBlocks(blocks = []) {
  return blocks.map((b) => b.type === 'text' ? md(b.text)
    : b.type === 'video' ? `<figure><div class="video"><iframe src="${esc(b.embed)}" allow="fullscreen; picture-in-picture" loading="lazy" title="${esc(b.caption || 'Video')}"></iframe></div>${b.caption ? `<figcaption class="muted">${esc(b.caption)}</figcaption>` : ''}</figure>`
    : b.type === 'image' ? `<figure><img class="block" src="${esc(b.url)}" alt="${esc(b.alt)}" loading="lazy">${b.caption ? `<figcaption class="muted">${esc(b.caption)}</figcaption>` : ''}</figure>` : '').join('');
}

// Shared top bar + site colours and fonts from the back office.
export async function shell() {
  const [user, s] = await Promise.all([auth.me().catch(() => null), content.settings().catch(() => null)]);
  if (s) {
    const r = document.documentElement.style;
    r.setProperty('--bg', s.color_background); r.setProperty('--text', s.color_text); r.setProperty('--primary', s.color_primary); r.setProperty('--accent', s.color_accent);
    const fams = [s.font_heading, s.font_body].filter(Boolean);
    if (fams.length) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${encodeURIComponent(f)}`).join('&')}&display=swap`; document.head.append(l); }
    r.setProperty('--font-h', `'${s.font_heading}', system-ui, sans-serif`); r.setProperty('--font-b', `'${s.font_body}', Georgia, serif`);
  }
  const nav = document.createElement('nav'); nav.className = 'top';
  nav.innerHTML = `<a class="brand" href="/">${esc(s?.site_title || 'Elizbar')}</a><a href="/#webinars">Webinars</a><a href="/news.html">News</a>`
    + (user ? `<a href="/account.html">My account</a>${user.isAdmin ? '<a href="/admin.html">Back office</a>' : ''}<a href="#" id="signout">Sign out</a>` : '<a href="/signin.html">Sign in</a><a class="btn" href="/signup.html">Sign up</a>');
  document.body.prepend(nav);
  $('#signout')?.addEventListener('click', async (e) => { e.preventDefault(); await auth.signout(); location.href = '/'; });
  return { user, settings: s };
}
