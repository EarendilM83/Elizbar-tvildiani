import { sessions, modules, byId, anySession, anyModule } from './catalog.js';
import { config } from './config.js';
import { listMethods } from './payments/index.js';
import { getOrders } from './orders.js';
import { subscribed } from './newsletter.js';
import { requireUser } from './auth.js';
import { getForm } from './content/forms.js';
import { renderField } from './content/fields.js';
import { layout, esc, translator, dateLabel, money, cover, icon } from './ui.js';

function selectionGroup(group, lang, chosen, excluded) {
  const t = translator(lang),
    list = group ? group.sessionIds.map(byId) : sessions.filter((s) => !s.moduleId);
  const rows = list
    .map((s) => {
      const reason = excluded.get(s.id);
      return `<label class="pick">
      <input type="checkbox" name="session" data-cents="${s.priceCents}" value="${s.id}" ${reason ? 'disabled' : chosen.includes(s.id) ? 'checked' : ''}>
      <img src="${esc(cover(s, lang))}" width="70" height="46" alt=""><span>${s.title[lang]}<small>${dateLabel(s, lang)}</small></span>
      <strong>${reason || money(s.priceCents)}</strong></label>`;
    })
    .join('');
  const open = list.some((s) => chosen.includes(s.id));
  return `<details class="pick-group" ${open ? 'open' : ''}>
    <summary>${icon('chevron-down', 18)} <span>${group ? group.title[lang] : t('Standalone webinars', 'ცალკეული ვებინარები')}</span><small>${list.length}</small></summary>
    ${group ? `<label class="check-all"><input type="checkbox" data-all> ${t('Select full module', 'სრული მოდულის არჩევა')}</label>` : ''}
    ${rows}</details>`;
}

function checkout(req, db, chosen) {
  const lang = req.lang,
    t = translator(lang);
  const excluded = new Map();
  if (req.user) {
    for (const order of getOrders(db, req.user.id)) {
      if (!['paid', 'awaiting_confirmation'].includes(order.status)) continue;
      for (const id of order.sessionIds)
        excluded.set(id, order.status === 'paid' ? t('Enrolled', 'ჩაწერილი ხარ') : t('In review', 'მოწმდება'));
    }
  }
  const active = chosen.filter((id) => !excluded.has(id));
  const subscribedAlready = !!req.user && subscribed(db, req.user.email);
  const methods = listMethods();
  const labels = {
    stripe: ['credit-card', t('Card via Stripe', 'ბარათი · Stripe')],
    paypal: ['wallet', 'PayPal'],
    usdt_bep20: ['coins', 'USDT · BEP20'],
  };
  const available = methods.find((m) => m.enabled);
  const groups = [null, ...modules].sort(
    (a, b) => Number(b?.id === byId(chosen[0])?.moduleId) - Number(a?.id === byId(chosen[0])?.moduleId)
  );
  const title = t('Checkout', 'გადახდა');
  const body = `<div class="container pay-page"><h1>${title}</h1>
    <form id="selection" class="pay-grid" data-user="${req.user ? 'yes' : 'no'}" data-subscribed="${subscribedAlready}">
      <section><h2>${t('Choose your webinars', 'აირჩიე ვებინარები')}</h2>
        <p class="muted">${t('Join one session, select several, or take a full module. Each place is for one person.', 'აირჩიე ერთი ან რამდენიმე შეხვედრა ან სრული მოდული. თითოეული ადგილი ერთი ადამიანისთვისაა.')}</p>
        ${groups.map((group) => selectionGroup(group, lang, chosen, excluded)).join('')}
        ${excluded.size ? `<a class="pay-link" href="/account/history">${t('See existing orders', 'არსებული შეკვეთები')} ${icon('arrow-right', 16)}</a>` : ''}
      </section>
      <aside class="pay-box"><h2>${t('Your order', 'შენი შეკვეთა')}</h2>
        <div class="price-line"><span>${t('Selected webinars', 'არჩეული ვებინარები')} · <span data-count>${active.length}</span></span>
        <strong aria-live="polite" data-total>${money(active.reduce((sum, id) => sum + byId(id).priceCents, 0))}</strong></div>
        <h3>${t('Payment method', 'გადახდის მეთოდი')}</h3>
        ${methods
          .map(
            (m) => `<label class="method">
          <input type="radio" name="provider" value="${m.id}" ${!m.enabled ? 'disabled' : available === m ? 'checked' : ''}>
          ${icon(labels[m.id][0])}${labels[m.id][1]}${m.enabled ? '' : `<small>${t('Unavailable', 'მიუწვდომელია')}</small>`}</label>`
          )
          .join('')}
        <p class="muted" data-manual>${t('USDT payments require manual confirmation.', 'USDT გადახდას ხელით ვადასტურებთ.')}</p>
        ${
          req.user
            ? `<fieldset class="pay-details"><legend>${t('Your details', 'შენი მონაცემები')}</legend>
          ${getForm(db, 'checkout').fields
            .filter((f) => f.enabled && !(f.id === 'newsletter' && subscribedAlready))
            .map((f) => renderField(f, lang, { value: { email: req.user.email, name: req.user.name }[f.id], readonly: f.id === 'email' }))
            .join('')}</fieldset>`
            : `<p class="muted">${t('Sign in or create an account to save your webinars and continue.', 'გასაგრძელებლად შედი ანგარიშში ან დარეგისტრირდი.')}</p>`
        }
        <p role="alert"></p>
        <button class="btn btn-primary" type="submit" ${available && active.length ? '' : 'disabled'}>${req.user ? t('Continue to payment', 'გადახდაზე გადასვლა') : t('Sign in to continue', 'შესვლა და გაგრძელება')} ${icon('arrow-right', 18)}</button>
        ${req.user ? '' : `<a class="btn btn-outline" data-create href="/signup?next=${encodeURIComponent('/checkout?ids=' + active.join(','))}">${t('Create an account', 'ანგარიშის შექმნა')}</a>`}
      </aside>
    </form></div>`;
  return { title, body };
}

function status(req, order) {
  const t = translator(req.lang);
  const title = t('Order details', 'შეკვეთის დეტალები');
  const summary =
    anyModule(order.productId)?.title[req.lang] ||
    order.sessionIds
      .map((id) => anySession(id)?.title[req.lang])
      .filter(Boolean)
      .join(' · ') ||
    order.productName;
  const body = `<div class="container pay-page">
    <section class="pay-box receipt" data-order="${esc(order.id)}"><h1>${title}</h1>
    <div class="price-line"><span>${esc(summary)}</span><strong>${money(Math.round(order.amount * 100))}</strong></div>
    <p class="muted">${esc(order.id)}</p><h2 data-state aria-live="polite">${t('Checking payment…', 'გადახდა მოწმდება…')}</h2>
    <p data-note></p>
    <form id="transaction" hidden>
      ${!config.production ? `<p class="network"><strong>${t('Local preview. Do not send funds.', 'ლოკალური ვერსია. თანხა არ გადარიცხო.')}</strong></p>` : ''}
      <p class="network">${t('Only send USDT on BNB Smart Chain (BEP20). Check the network, recipient and amount in your wallet.', 'გადარიცხე მხოლოდ USDT, BNB Smart Chain (BEP20) ქსელში. საფულეში გადაამოწმე ქსელი, მისამართი და თანხა.')}</p>
      <img data-qr width="176" height="176" alt="${t('Recipient address QR', 'მიმღების მისამართის QR კოდი')}">
      <div class="wallet"><code data-address></code><button type="button" data-copy>${icon('copy', 18)} ${t('Copy', 'კოპირება')}</button></div>
      <label>${t('Transaction hash', 'ტრანზაქციის ჰეში')}<input required class="field" name="hash" maxlength="66" pattern="0x[0-9a-fA-F]{64}" placeholder="0x…" autocomplete="off"></label>
      <p class="muted">${t('Submit once after sending. Keep proof that you own the sending wallet.', 'გადარიცხვის შემდეგ გამოაგზავნე ერთხელ. შეინახე საფულის მფლობელობის დამადასტურებელი საბუთი.')}</p>
      <button class="btn btn-primary" type="submit">${t('Submit for review', 'გადამოწმებაზე გაგზავნა')}</button>
    </form>
    <p role="alert"></p>
    <a data-action class="btn btn-primary" hidden></a>
    <a class="pay-link" href="/account/history">${t('Purchase history', 'შესყიდვების ისტორია')} ${icon('arrow-right', 16)}</a></section></div>`;
  return { title, body };
}

export function checkoutPages(app, db) {
  const render = (req, res, content) => res.send(layout(req, { ...content, css: 'checkout', script: 'checkout' }));
  app.get('/checkout', (req, res, next) => {
    const ids = [
      ...new Set(
        String(req.query.ids || '')
          .split(',')
          .filter(Boolean)
      ),
    ];
    if (!ids.length) return res.redirect('/webinars');
    if (!ids.every(byId)) return next();
    render(req, res, checkout(req, db, ids));
  });
  app.post('/checkout/reminder', requireUser, (req, res) => {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > sessions.length || !ids.every(byId))
      return res.sendStatus(400);
    if (subscribed(db, req.user.email)) {
      db.prepare(
        `INSERT INTO checkout_intents(user_id,ids,lang) VALUES (?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET ids=excluded.ids,lang=excluded.lang,created_at=datetime('now'),sent_at=NULL
        WHERE checkout_intents.ids <> excluded.ids`
      ).run(req.user.id, ids.join(','), req.lang);
    }
    res.sendStatus(204);
  });
  app.get('/success', (req, res, next) => {
    if (!req.user) return res.redirect('/signin?next=' + encodeURIComponent(req.originalUrl));
    const order = getOrders(db, req.user.id).find((o) => o.id === req.query.order);
    if (!order) return next();
    render(req, res, status(req, order));
  });
}
