import { config } from '../config.js';
import { allSessions, anySession, sessions } from '../catalog.js';
import { emailTemplates } from '../content/emails.js';
import { readAnswers } from '../content/forms.js';
import { setting } from '../content/settings.js';
import { slotById } from '../content/media.js';
import { listMethods } from '../payments/index.js';
import { getAdminOrders, privateLink } from '../orders.js';
import { cover, money } from '../ui.js';
import { badge, dateOnly, dateTime, emptyState, esc, icon, link, lozenge, message, say } from './ui.js';

const statusLook = { paid: 'success', pending: 'neutral', awaiting_confirmation: 'warning', failed: 'danger', cancelled: 'neutral' };
const statusText = (t) => ({
  paid: t('Paid', 'გადახდილია'),
  pending: t('Not paid yet', 'გადასახდელია'),
  awaiting_confirmation: t('Needs your review', 'შესამოწმებელია'),
  failed: t('Failed', 'ვერ შესრულდა'),
  cancelled: t('Cancelled', 'გაუქმებულია'),
});
const providers = { stripe: 'Stripe', paypal: 'PayPal', usdt_bep20: 'USDT · BEP20' };
const amount = (order) => (order.currency === 'USD' ? money(Math.round(order.amount * 100)) : order.amount + ' ' + order.currency);
const needsReview = (o) =>
  o.provider === 'usdt_bep20' && o.status === 'awaiting_confirmation' && o.sessionIds.length > 0 && o.walletAddress && o.providerRef;
const titles = (order, lang) =>
  order.sessionIds.length && order.sessionIds.every(anySession)
    ? order.sessionIds.map((id) => anySession(id).title[lang])
    : [order.productName];

export const enrolled = (db) =>
  new Map(db.prepare(`SELECT session_id, count(DISTINCT o.user_id) n FROM order_sessions i JOIN orders o ON o.id = i.order_id
    WHERE o.status = 'paid' GROUP BY session_id`).all().map((row) => [row.session_id, row.n]));

function orderTable(orders, lang) {
  const t = say(lang);
  const labels = statusText(t);
  return `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Customer', 'მომხმარებელი')}</th><th>${t('Order', 'შეკვეთა')}</th>
    <th>${t('Status', 'სტატუსი')}</th><th>${t('Paid with', 'მეთოდი')}</th><th>${t('Date', 'თარიღი')}</th><th class="number">${t('Total', 'ჯამი')}</th></tr></thead><tbody>
    ${orders.map((o) => {
      const names = titles(o, lang);
      return `<tr><td><a class="row-link" href="/admin/orders/${encodeURIComponent(o.id)}">${esc(o.name || o.email)}</a>${o.name ? `<small>${esc(o.email)}</small>` : ''}</td>
        <td>${esc(names[0])}${names.length > 1 ? ` <span class="subtle">+${names.length - 1}</span>` : ''}</td>
        <td>${lozenge(labels[o.status] || o.status, statusLook[o.status])}</td><td>${esc(providers[o.provider] || o.provider)}</td>
        <td>${esc(dateOnly(o.createdAt, lang))}</td><td class="number"><strong>${esc(amount(o))}</strong></td></tr>`;
    }).join('')}</tbody></table></div>`;
}

function overview(req, db) {
  const { lang } = req;
  const t = say(lang);
  const one = (sql) => Object.values(db.prepare(sql).get())[0];
  const orders = getAdminOrders(db);
  const waiting = orders.filter(needsReview);
  const people = enrolled(db);
  const stats = [
    ['wallet', t('Paid orders, last 30 days', 'გადახდილი შეკვეთები, ბოლო 30 დღე'), one("SELECT count(*) FROM orders WHERE status = 'paid' AND paid_at > datetime('now', '-30 days')"), '/admin/orders?status=paid'],
    ['banknote', t('Received, last 30 days', 'მიღებული თანხა, ბოლო 30 დღე'), money(one("SELECT coalesce(sum(amount_cents), 0) FROM orders WHERE status = 'paid' AND currency = 'USD' AND paid_at > datetime('now', '-30 days')")), '/admin/orders?status=paid'],
    ['users', t('Customers', 'მომხმარებლები'), one('SELECT count(*) FROM users'), '/admin/customers'],
    ['mail', t('Newsletter subscribers', 'სიახლეების გამომწერები'), one('SELECT count(*) FROM newsletter_subscribers'), '/admin/customers?view=subscribers'],
  ];
  const next = sessions.filter((s) => Date.parse(s.startsAt) + s.durationMin * 60000 > Date.now()).slice(0, 4);
  const methods = listMethods().filter((m) => m.enabled).map((m) => m.id);
  const social = setting('social');
  const steps = [
    [!!config.brevo.apiKey, t('Connect Brevo so emails reach people', 'დააკავშირეთ Brevo, რომ წერილები გაიგზავნოს'), '/admin/emails'],
    [methods.includes('stripe') || methods.includes('paypal'), t('Turn on card or PayPal payments', 'ჩართეთ ბარათით ან PayPal-ით გადახდა'), '/admin/settings#payments'],
    [next.length > 0 && next.every((s) => privateLink(db, 'MEETING_URL', s)), t('Add joining links to the next webinars', 'დაამატეთ შესვლის ბმულები მომდევნო ვებინარებს'), next[0] ? '/admin/webinars/' + next[0].id : '/admin/webinars'],
    [!/^https:\/\/www\.(tiktok|instagram)\.com\/?$/.test(social.tiktok) && !/^https:\/\/www\.(tiktok|instagram)\.com\/?$/.test(social.instagram), t('Add your TikTok and Instagram pages', 'დაამატეთ თქვენი TikTok და Instagram გვერდები'), '/admin/settings'],
    [!setting('legal').draft, t('Finish the terms and privacy pages', 'დაასრულეთ წესებისა და კონფიდენციალურობის გვერდები'), '/admin/texts/terms'],
  ];
  const done = steps.filter(([ok]) => ok).length;
  const changes = db.prepare('SELECT * FROM admin_log ORDER BY id DESC LIMIT 6').all();
  const body = `
    ${waiting.length ? message('warning', waiting.length === 1 ? t('1 payment needs your review', '1 გადახდა შესამოწმებელია') : t(`${waiting.length} payments need your review`, `${waiting.length} გადახდა შესამოწმებელია`),
      t('These buyers sent USDT and wait for access.', 'მყიდველებმა USDT გადმორიცხეს და წვდომას ელოდებიან.'), `<div class="message-actions"><a href="/admin/orders?status=awaiting_confirmation">${t('Review payments', 'გადახდების შემოწმება')}</a></div>`) : ''}
    <div class="stats">${stats.map(([glyph, label, value, href]) => `<a class="stat" href="${href}"><span class="stat-icon">${icon(glyph, 18)}</span><strong>${esc(value)}</strong><span>${label}</span></a>`).join('')}</div>
    <div class="columns"><section class="card"><header><h2>${t('Next webinars', 'მომდევნო ვებინარები')}</h2>${link('/admin/webinars', t('All webinars', 'ყველა ვებინარი'), '', 'subtle compact')}</header>
      ${next.length ? `<ul class="event-list">${next.map((s) => `<li><a href="/admin/webinars/${s.id}"><img src="${esc(cover(s, lang))}" alt="" loading="lazy">
        <span><strong>${esc(s.title[lang])}</strong><small>${esc(dateTime(s.startsAt, lang))} · ${t('Tbilisi', 'თბილისი')}</small></span>
        <span class="event-side"><span>${icon('users', 15)} ${people.get(s.id) || 0}</span>${privateLink(db, 'MEETING_URL', s) ? lozenge(t('Link ready', 'ბმული მზადაა'), 'success') : lozenge(t('No joining link', 'ბმული აკლია'), 'warning')}</span></a></li>`).join('')}</ul>`
        : emptyState('calendar-plus', t('Nothing is scheduled', 'განრიგი ცარიელია'), t('Add a webinar and it appears on the site right away.', 'დაამატეთ ვებინარი და ის მაშინვე გამოჩნდება საიტზე.'), link('/admin/webinars/new', t('New webinar', 'ახალი ვებინარი'), 'plus', 'primary'))}
    </section>
    <div class="stack"><section class="card"><header><h2>${t('Getting ready', 'მზადება გაშვებისთვის')}</h2><span class="subtle">${done} / ${steps.length}</span></header>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${steps.length}" aria-valuenow="${done}" aria-label="${t('Getting ready', 'მზადება')}"><i style="width:${(done / steps.length) * 100}%"></i></div>
      <ul class="checklist">${steps.map(([ok, text, href]) => `<li class="${ok ? 'done' : ''}">${icon(ok ? 'circle-check' : 'circle', 18)}${ok ? `<span>${text}</span>` : `<a href="${href}">${text}</a>`}</li>`).join('')}</ul></section>
    <section class="card"><header><h2>${t('Recent changes', 'ბოლო ცვლილებები')}</h2></header>
      ${changes.length ? `<ul class="activity">${changes.map((c) => `<li><strong>${esc(areaName(c.area, t))}</strong> ${esc(itemName(c, lang))}<small>${esc(dateTime(c.created_at, lang))} · ${esc(c.email)}</small></li>`).join('')}</ul>` : `<p class="subtle">${t('Changes you save will be listed here.', 'აქ გამოჩნდება თქვენი შენახული ცვლილებები.')}</p>`}</section></div></div>`;
  return { title: t('Overview', 'მიმოხილვა'), current: '/admin', body };
}
const areaName = (area, t) => ({
  texts: t('Texts', 'ტექსტები'), media: t('Pictures', 'სურათები'), webinar: t('Webinar', 'ვებინარი'), module: t('Module', 'მოდული'),
  form: t('Form', 'ფორმა'), email: t('Email', 'წერილი'), settings: t('Settings', 'პარამეტრები'), order: t('Order', 'შეკვეთა'), badge: t('Badge', 'ნიშანი'),
})[area] || area;
function itemName({ area, item }, lang) {
  const t = say(lang);
  if (area === 'email') return emailTemplates.find((e) => e.id === item)?.name[lang] || t('Header and footer', 'ზედა და ქვედა ნაწილი');
  if (area === 'form') return { signup: t('Registration', 'რეგისტრაცია'), signin: t('Sign in', 'შესვლა'), checkout: t('Checkout', 'გადახდა') }[item] || item;
  if (area === 'media') return item.split(',').map((id) => slotById(id)?.label[lang] || t('Introduction video', 'გაცნობითი ვიდეო')).join(', ');
  return item;
}

function orderList(req, db) {
  const { lang } = req;
  const t = say(lang);
  const all = getAdminOrders(db);
  const labels = statusText(t);
  const filters = [['', t('All', 'ყველა'), all], ...['awaiting_confirmation', 'paid', 'pending'].map((s) => [s, labels[s], all.filter((o) => o.status === s)]),
    ['closed', t('Closed', 'დახურული'), all.filter((o) => ['failed', 'cancelled'].includes(o.status))]];
  const chosen = filters.find(([id]) => id === req.query.status) || filters[0];
  const q = String(req.query.q || '').trim().toLowerCase().slice(0, 100);
  const shown = chosen[2].filter((o) => !q || [o.email, o.name, o.id, ...titles(o, lang)].some((v) => v?.toLowerCase().includes(q)));
  const body = `<nav class="tabs" aria-label="${t('Filter orders', 'შეკვეთების ფილტრი')}">${filters.map(([id, text, list]) => `<a href="/admin/orders${id ? '?status=' + id : ''}" ${id === chosen[0] ? 'aria-current="true"' : ''}>${text} ${badge(list.length)}</a>`).join('')}</nav>
    <form class="toolbar"><input type="hidden" name="status" value="${esc(chosen[0])}"><span class="search-field">${icon('search', 16)}<input class="textfield" type="search" name="q" value="${esc(q)}" placeholder="${t('Search by customer, webinar or order number', 'ძებნა სახელით, ვებინარით ან შეკვეთის ნომრით')}" aria-label="${t('Search orders', 'შეკვეთების ძებნა')}"></span></form>
    ${shown.length ? orderTable(shown, lang) : emptyState('receipt-text', q || chosen[0] ? t('No matching orders', 'შეკვეთები ვერ მოიძებნა') : t('No orders yet', 'შეკვეთები ჯერ არ არის'), t('New orders appear here as soon as someone checks out.', 'ახალი შეკვეთები აქ გამოჩნდება.'))}`;
  return { title: t('Orders', 'შეკვეთები'), current: '/admin/orders', body };
}

function orderPage(req, db, o) {
  const { lang } = req;
  const t = say(lang);
  const answers = readAnswers(db, 'order', o.id);
  const facts = [
    [t('Status', 'სტატუსი'), lozenge(statusText(t)[o.status] || o.status, statusLook[o.status])],
    [t('Total', 'ჯამი'), `<strong>${esc(amount(o))}</strong>`],
    [t('Payment method', 'გადახდის მეთოდი'), esc(providers[o.provider] || o.provider)],
    [t('Ordered', 'შეკვეთის დრო'), esc(dateTime(o.createdAt, lang))],
    ...(o.paidAt ? [[t('Paid', 'გადახდის დრო'), esc(dateTime(o.paidAt, lang))]] : []),
  ];
  const review = needsReview(o)
    ? `<section class="card attention"><header><h2>${t('Check this USDT payment', 'შეამოწმეთ USDT გადახდა')}</h2></header>
      <ol class="steps"><li>${t('Open the transfer and check that it succeeded.', 'გახსენით გადარიცხვა და ნახეთ, შესრულდა თუ არა.')}
          <a href="https://bscscan.com/tx/${encodeURIComponent(o.providerRef)}" target="_blank" rel="noopener noreferrer">${t('View on BscScan', 'ნახვა BscScan-ზე')} ${icon('external-link', 14)}</a></li>
        <li>${t('The amount must be', 'თანხა უნდა იყოს')} <strong>${Number(o.amount).toFixed(2)} USDT</strong>, ${t('on the BEP20 network, sent to', 'BEP20 ქსელში, მისამართზე')} <code>${esc(o.walletAddress)}</code></li>
        <li>${t('Ask the buyer to prove that the sending wallet is theirs. Anyone can copy a transaction number.', 'სთხოვეთ მყიდველს დაადასტუროს, რომ გამგზავნი საფულე მისია. ტრანზაქციის ნომრის კოპირება ყველას შეუძლია.')}</li></ol>
      <form data-review="${esc(o.id)}" class="button-row"><button type="submit" class="button primary" value="mark-paid">${t('Confirm payment', 'გადახდის დადასტურება')}</button>
        <button type="submit" class="button" value="cancel">${t('Cancel order', 'შეკვეთის გაუქმება')}</button></form></section>`
    : '';
  const body = `<div class="columns"><div class="stack">${review}
      <section class="card"><header><h2>${t('Webinars in this order', 'შეკვეთილი ვებინარები')}</h2></header><ul class="event-list">
        ${o.sessionIds.map((id) => anySession(id)).filter(Boolean).map((s) => `<li><a href="/admin/webinars/${s.id}"><img src="${esc(cover(s, lang))}" alt=""><span><strong>${esc(s.title[lang])}</strong><small>${esc(dateTime(s.startsAt, lang))}</small></span></a></li>`).join('') || `<li>${esc(o.productName)}</li>`}</ul></section>
      <section class="card"><header><h2>${t('Answers at checkout', 'პასუხები გადახდის გვერდზე')}</h2></header>
        ${answers.length ? `<dl class="facts">${answers.map((a) => `<div><dt>${esc(a.label)}</dt><dd>${a.value === 'yes' ? t('Yes', 'დიახ') : esc(a.value)}</dd></div>`).join('')}</dl>` : `<p class="subtle">${t('No extra questions were answered.', 'დამატებითი პასუხები არ არის.')}</p>`}</section></div>
    <div class="stack"><section class="card"><header><h2>${t('Payment', 'გადახდა')}</h2></header><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        ${o.providerRef ? `<p class="reference"><small>${t('Payment reference', 'გადახდის ნომერი')}</small><code>${esc(o.providerRef)}</code></p>` : ''}</section>
      <section class="card"><header><h2>${t('Customer', 'მომხმარებელი')}</h2></header><p><strong>${esc(o.name || o.email)}</strong><br>${esc(o.email)}</p>${link('/admin/customers/' + o.userId, t('Open profile', 'პროფილის გახსნა'), 'user', '')}</section></div></div>`;
  return { title: t('Order', 'შეკვეთა') + ' ' + o.id.slice(4, 12), current: '/admin/orders', crumbs: [[t('Orders', 'შეკვეთები'), '/admin/orders']], body };
}

function customerList(req, db) {
  const { lang } = req;
  const t = say(lang);
  const subscribers = req.query.view === 'subscribers';
  const q = String(req.query.q || '').trim().slice(0, 100);
  const like = '%' + q.replace(/[\\%_]/g, '\\$&') + '%';
  const rows = subscribers
    ? db.prepare(`SELECT n.email, n.name, n.source, n.lang, n.created_at, u.id FROM newsletter_subscribers n LEFT JOIN users u ON u.email = n.email
        WHERE n.email LIKE ? ESCAPE '\\' OR n.name LIKE ? ESCAPE '\\' ORDER BY n.created_at DESC LIMIT 500`).all(like, like)
    : db.prepare(`SELECT u.id, u.email, u.name, u.created_at, u.email_verified_at, (SELECT count(*) FROM orders WHERE user_id = u.id AND status = 'paid') paid,
        EXISTS(SELECT 1 FROM newsletter_subscribers WHERE email = u.email) news FROM users u
        WHERE u.email LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\' ORDER BY u.id DESC LIMIT 500`).all(like, like);
  const total = (table) => db.prepare('SELECT count(*) n FROM ' + table).get().n;
  const table = subscribers
    ? `<thead><tr><th>${t('Email', 'ელფოსტა')}</th><th>${t('Language', 'ენა')}</th><th>${t('Joined from', 'საიდან')}</th><th>${t('Since', 'თარიღი')}</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.id ? `<a class="row-link" href="/admin/customers/${r.id}">${esc(r.email)}</a>` : esc(r.email)}${r.name ? `<small>${esc(r.name)}</small>` : ''}</td>
        <td>${r.lang === 'ka' ? 'ქართული' : 'English'}</td><td>${{ form: t('Newsletter form', 'გამოწერის ფორმა'), signup: t('Registration', 'რეგისტრაცია'), profile: t('Profile', 'პროფილი') }[r.source] || ''}</td><td>${esc(dateOnly(r.created_at, lang))}</td></tr>`).join('')}</tbody>`
    : `<thead><tr><th>${t('Customer', 'მომხმარებელი')}</th><th>${t('Email', 'ელფოსტა')}</th><th>${t('Newsletter', 'სიახლეები')}</th><th>${t('Registered', 'რეგისტრაცია')}</th><th class="number">${t('Paid orders', 'გადახდილი')}</th></tr></thead><tbody>${rows.map((r) => `<tr><td><a class="row-link" href="/admin/customers/${r.id}">${esc(r.name || r.email)}</a>${r.name ? `<small>${esc(r.email)}</small>` : ''}</td>
        <td>${r.email_verified_at ? lozenge(t('Confirmed', 'დადასტურებული'), 'success') : lozenge(t('Not confirmed', 'დაუდასტურებელი'))}</td><td>${r.news ? t('Subscribed', 'გამოწერილი') : `<span class="subtle">${t('No', 'არა')}</span>`}</td><td>${esc(dateOnly(r.created_at, lang))}</td><td class="number">${r.paid}</td></tr>`).join('')}</tbody>`;
  const tab = (view, text, n) => `<a href="/admin/customers${view ? '?view=' + view : ''}" ${(view === 'subscribers') === subscribers ? 'aria-current="true"' : ''}>${text} ${badge(n)}</a>`;
  const body = `<nav class="tabs" aria-label="${t('Lists', 'სიები')}">${tab('', t('Accounts', 'ანგარიშები'), total('users'))}${tab('subscribers', t('Subscribers', 'გამომწერები'), total('newsletter_subscribers'))}</nav>
    <form class="toolbar">${subscribers ? '<input type="hidden" name="view" value="subscribers">' : ''}<span class="search-field">${icon('search', 16)}<input class="textfield" type="search" name="q" value="${esc(q)}" placeholder="${t('Search by name or email', 'ძებნა სახელით ან ელფოსტით')}" aria-label="${t('Search', 'ძებნა')}"></span></form>
    ${rows.length ? `<div class="table-wrap"><table class="table">${table}</table></div>` : emptyState('users', t('No one here yet', 'სია ცარიელია'), t('People appear here when they register or subscribe.', 'აქ გამოჩნდებიან რეგისტრირებული მომხმარებლები და გამომწერები.'))}`;
  return { title: t('Customers', 'მომხმარებლები'), current: '/admin/customers', body };
}

function customerPage(req, db, user) {
  const { lang } = req;
  const t = say(lang);
  const orders = getAdminOrders(db).filter((o) => o.userId === user.id);
  const answers = readAnswers(db, 'user', user.id);
  const facts = [
    [t('Email', 'ელფოსტა'), `${esc(user.email)} ${user.email_verified_at ? lozenge(t('Confirmed', 'დადასტურებული'), 'success') : lozenge(t('Not confirmed', 'დაუდასტურებელი'))}`],
    [t('Registered', 'რეგისტრაცია'), esc(dateTime(user.created_at, lang))],
    [t('Language', 'ენა'), user.lang === 'ka' ? 'ქართული' : 'English'],
    [t('Signs in with', 'შესვლა'), [user.password_hash && t('Password', 'პაროლი'), user.google_sub && 'Google'].filter(Boolean).join(', ') || '–'],
    [t('Newsletter', 'სიახლეები'), db.prepare('SELECT 1 FROM newsletter_subscribers WHERE email = ?').get(user.email) ? t('Subscribed', 'გამოწერილი') : t('Not subscribed', 'არ არის გამოწერილი')],
  ];
  const body = `<div class="columns"><div class="stack"><section class="card flush"><header><h2>${t('Orders', 'შეკვეთები')}</h2></header>${orders.length ? orderTable(orders, lang) : `<p class="subtle">${t('No orders yet.', 'შეკვეთები ჯერ არ არის.')}</p>`}</section></div>
    <div class="stack"><section class="card"><header><h2>${t('Details', 'მონაცემები')}</h2></header><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>
      ${answers.length ? `<section class="card"><header><h2>${t('Registration answers', 'რეგისტრაციის პასუხები')}</h2></header><dl class="facts">${answers.map((a) => `<div><dt>${esc(a.label)}</dt><dd>${a.value === 'yes' ? t('Yes', 'დიახ') : esc(a.value)}</dd></div>`).join('')}</dl></section>` : ''}</div></div>`;
  return { title: user.name || user.email, current: '/admin/customers', crumbs: [[t('Customers', 'მომხმარებლები'), '/admin/customers']], body };
}

export function salesPages(app, db, { show }) {
  app.get('/admin', (req, res) => show(req, res, overview(req, db)));
  app.get('/admin/orders', (req, res) => show(req, res, orderList(req, db)));
  app.get('/admin/orders/:id', (req, res, next) => {
    const order = getAdminOrders(db).find((o) => o.id === req.params.id);
    return order ? show(req, res, orderPage(req, db, order)) : next();
  });
  app.get('/admin/customers', (req, res) => show(req, res, customerList(req, db)));
  app.get('/admin/customers/:id', (req, res, next) => {
    const user = /^\d{1,15}$/.test(req.params.id) && db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
    return user ? show(req, res, customerPage(req, db, user)) : next();
  });
}
