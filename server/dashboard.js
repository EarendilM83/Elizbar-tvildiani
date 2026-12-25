import { isAdmin } from './auth.js';
import { customFields, getForm, missingAnswers, readAnswers } from './content/forms.js';
import { renderField } from './content/fields.js';
import { sessions, modules, byId, groupFor, allSessions, allModules, anySession, anyModule } from './catalog.js';
import { subscribed } from './newsletter.js';
import { getAccess, getOrders, privateLink } from './orders.js';
import { layout, esc, icon, cover, dateLabel, money, translator as translate } from './ui.js';

const endTime = (s) => Date.parse(s.startsAt) + s.durationMin * 60000;

function navigation(req, current) {
  const t = translate(req.lang);
  const { name, email } = req.user;
  const initials = (name || email)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => [...part][0])
    .join('')
    .toUpperCase();
  const links = [
    ['/account', 'video', t('My webinars', 'ჩემი ვებინარები')],
    ['/account/modules', 'layers', t('My modules', 'ჩემი მოდულები')],
    ['/account/community', 'users', t('Community', 'საზოგადოება')],
    ['/account/history', 'receipt', t('Purchase history', 'შესყიდვების ისტორია')],
    ['/account/profile', 'user', t('Profile settings', 'პროფილის პარამეტრები')],
  ];
  if (isAdmin(req.user)) links.push(['/admin', 'shield-check', t('Back office', 'მართვის პანელი')]);
  return `
    <aside class="dash-side">
      <div class="dash-user">
        <span class="dash-initials" aria-hidden="true">${esc(initials)}</span>
        <div><strong>${esc(name || t('My account', 'ჩემი ანგარიში'))}</strong><span class="muted">${esc(email)}</span></div>
      </div>
      <nav aria-label="${t('My account', 'ჩემი ანგარიში')}">
        ${links.map(([href, glyph, label]) => `<a href="${href}"${href === current ? ' aria-current="page"' : ''}>${icon(glyph, 18)} ${label}</a>`).join('')}
        <button type="button" data-signout>${icon('log-out', 18)} ${t('Sign out', 'გასვლა')}</button>
      </nav>
    </aside>`;
}

function page(req, res, db, current, title, content) {
  const t = translate(req.lang);
  const missing = missingAnswers(db, req.user.id).length > 0;
  const verified = req.query.verified === '1' && req.user.email_verified_at;
  const body = `<div class="container dashboard">
    ${navigation(req, current)}
    <section class="dash-content">
      ${current !== '/account/profile' && missing ? `<a class="dash-note" href="/account/profile">${t('Finish your profile. A few details are still missing.', 'შეავსეთ პროფილი. რამდენიმე ველი ცარიელია.')} ${icon('arrow-right', 17)}</a>` : ''}
      ${verified ? `<p role="status" class="dash-note">${t('Your email is confirmed.', 'ელფოსტა დადასტურებულია.')}</p>` : ''}
      ${req.params.id ? `<a class="dash-link" href="${current}">${icon('arrow-left', 16)} ${current === '/account' ? t('My webinars', 'ჩემი ვებინარები') : t('My modules', 'ჩემი მოდულები')}</a>` : ''}
      <h1>${esc(title)}</h1>${content}
    </section>
  </div>`;
  res.send(layout(req, { title, body, css: 'dashboard', script: 'dashboard' }));
}

function empty(lang, heading, lead, showModules = false) {
  const t = translate(lang);
  const images = showModules ? modules : sessions;
  return `<div class="dash-empty">
    <div class="dash-covers" aria-hidden="true">${images
      .slice(0, 3)
      .map((s) => `<img alt="" src="${esc(cover(s, lang))}">`)
      .join('')}</div>
    <h2>${heading}</h2><p class="muted">${lead}</p>
    <a class="btn btn-primary" href="${showModules ? '/modules' : '/webinars'}">
      ${showModules ? t('Explore modules', 'მოდულების ნახვა') : t('Explore webinars', 'ვებინარების ნახვა')} ${icon('arrow-right', 17)}
    </a>
  </div>`;
}

function when(s, lang) {
  return `<span class="dash-time">${icon('calendar-days', 16)} <time datetime="${esc(s.startsAt)}">${esc(dateLabel(s, lang))}</time></span>
    <span class="dash-time">${icon('clock', 16)} ${s.durationMin} ${translate(lang)('min', 'წთ')}</span>`;
}

function webinars(owned, lang, waiting) {
  const t = translate(lang);
  const now = Date.now();
  const ordered = [...owned].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const listing = (heading, items) =>
    items.length
      ? `<h2 class="dash-label">${heading} · ${items.length}</h2>
    ${items
      .map(
        (s) => `<a class="dash-session" href="/account/webinars/${s.id}">
      <img loading="lazy" alt="" src="${esc(cover(s, lang))}">
      <div>
        <span class="dash-type">${
          Date.parse(s.startsAt) <= now && now < endTime(s)
            ? t('Live now', 'მიმდინარეობს')
            : esc(anyModule(s.moduleId)?.title[lang] || t('Standalone webinar', 'დამოუკიდებელი ვებინარი'))
        }</span>
        <h3>${esc(s.title[lang])}</h3><div class="dash-row">${when(s, lang)}</div>
      </div>
      ${icon('arrow-right', 23)}
    </a>`
      )
      .join('')}`
      : '';
  return (
    (waiting
      ? `<a class="dash-note" href="/account/history">${t('You have a payment in progress. View purchase history', 'გადახდა პროცესშია. ნახეთ შესყიდვების ისტორია')} ${icon('arrow-right', 17)}</a>`
      : '') +
    (owned.length
      ? listing(
          t('Upcoming events', 'მომავალი ღონისძიებები'),
          ordered.filter((s) => endTime(s) > now)
        ) +
        listing(t('Past webinars', 'ჩატარებული ვებინარები'), ordered.filter((s) => endTime(s) <= now).reverse())
      : empty(
          lang,
          t('No webinars yet', 'ჯერ არ გაქვთ ვებინარები'),
          t(
            'When you join a webinar, you’ll find the event link, community and materials here.',
            'ვებინარზე რეგისტრაციის შემდეგ აქ ნახავთ შეხვედრისა და ჯგუფის ბმულებს და სასწავლო მასალებს.'
          )
        ))
  );
}

// A buyer still sees a webinar or module that was hidden after the purchase.
const sessionsIn = (m, access) =>
  allSessions.filter((s) => s.moduleId === m.id && (s.visible || access.has(s.id))).map((s) => s.id);

function myModules(access, lang) {
  const t = translate(lang);
  const mine = allModules.filter((m) => sessionsIn(m, access).some((id) => access.has(id)));
  if (!mine.length)
    return empty(
      lang,
      t('No modules yet', 'ჯერ არ გაქვთ მოდულები'),
      t(
        'Join an entire module or choose just the sessions you want to attend.',
        'შემოუერთდით სრულ მოდულს ან აირჩიეთ თქვენთვის საინტერესო ვებინარები.'
      ),
      true
    );
  return mine
    .map((m) => {
      const ids = sessionsIn(m, access);
      const total = ids.length;
      const count = ids.filter((id) => access.has(id)).length;
      return `<a class="dash-session" href="/account/modules/${m.id}">
      <img src="${esc(cover(m, lang))}" alt="">
      <div>
        <span class="dash-type">${t('{count} of {total} webinars included', 'შეძენილია {count} ვებინარი {total}-დან', { count, total })}</span>
        <h2>${esc(m.title[lang])}</h2>
        <span class="dash-link">${t('View webinars', 'ვებინარების ნახვა')} ${icon('arrow-right', 16)}</span>
      </div>
    </a>`;
    })
    .join('');
}

function moduleDetail(m, access, lang) {
  const t = translate(lang);
  const ids = sessionsIn(m, access);
  const full = ids.every((id) => access.has(id));
  return `<article class="dash-module">
    <div class="dash-module-head">
      <img src="${esc(cover(m, lang))}" alt="">
      <div>
        <p>${esc(m.description[lang])}</p>
        ${groupFor(m.id) ? `<a class="dash-link" href="/modules/${m.id}">${full ? t('Module overview', 'მოდულის აღწერა') : t('Explore the full module', 'სრული მოდულის ნახვა')} ${icon('arrow-right', 16)}</a>` : ''}
      </div>
    </div>
    <ol>${ids
      .map((id, index) => {
        const s = anySession(id);
        const enrolled = access.has(id);
        return `<li><a href="${enrolled ? '/account' : ''}/webinars/${id}">
        <span class="muted">${String(index + 1).padStart(2, '0')}</span><div>${esc(s.title[lang])}
        <small class="muted">${esc(dateLabel(s, lang))}</small></div>
        <span class="dash-link">${enrolled ? t('Open', 'გახსნა') : t('Details', 'ვრცლად')} ${icon(enrolled ? 'arrow-right' : 'lock', 16)}</span>
      </a></li>`;
      })
      .join('')}</ol>
  </article>`;
}

function external(url, text, glyph = 'arrow-up-right', cls = 'dash-link') {
  return `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text} ${icon(glyph, 17)}</a>`;
}

function resource(url, label, glyph, availability) {
  if (url) return external(url, label, glyph, 'btn btn-outline');
  return `<button disabled type="button" class="btn btn-outline" aria-describedby="waiting-${glyph}">${label} ${icon(glyph, 17)}</button>
    <p id="waiting-${glyph}" class="muted">${availability}</p>`;
}

function participant(s, links, lang) {
  const t = translate(lang);
  const now = Date.now();
  const future = now < endTime(s);
  const study = resource(
    links.materialsUrl,
    t('Open Google Drive', 'Google Drive-ის გახსნა'),
    'arrow-up-right',
    now < endTime(s) + 48 * 3600000
      ? t(
          'The recap and homework will be available here 48 hours after the webinar.',
          'შეჯამება და საშინაო დავალება აქ ვებინარის დასრულებიდან 48 საათში გამოჩნდება.'
        )
      : t('Materials haven’t been uploaded yet.', 'მასალები ჯერ არ ატვირთულა.')
  );
  return `<article class="dash-feature">
    <img src="${esc(cover(s, lang))}" alt="">
    <div>
      <div class="dash-row">${when(s, lang)}</div>
      <p>${esc(s.description[lang])}</p>
      ${
        future
          ? links.meetingUrl
            ? external(links.meetingUrl, t('Join Webinar', 'ვებინარზე შესვლა'), 'video', 'btn btn-primary')
            : `<p class="dash-note">${t('The meeting link will appear here before the webinar.', 'შეხვედრის ბმული აქ ვებინარის დაწყებამდე გამოჩნდება.')}</p>`
          : ''
      }
      ${
        future
          ? `<div class="dash-row">
        ${links.google ? external(links.google, t('Google Calendar', 'Google კალენდარი'), 'calendar-plus') : ''}
        ${links.ics ? `<a class="dash-link" href="${esc(links.ics)}">${t('Download .ics', '.ics ფაილის ჩამოტვირთვა')} ${icon('download', 16)}</a>` : ''}
      </div>`
          : ''
      }
    </div>
  </article>
  <div class="dash-resources">
    <section><h2>${t('Community', 'საზოგადოება')}</h2>
      ${resource(
        links.telegramUrl,
        t('Join on Telegram', 'Telegram-ში გაწევრიანება'),
        'send',
        t(
          'The Telegram invitation will appear here when the group opens.',
          'Telegram-ის ბმული აქ ჯგუფის გახსნისთანავე გამოჩნდება.'
        )
      )}
    </section>
    <section><h2>${t('Study materials', 'სასწავლო მასალები')}</h2>${study}</section>
  </div>
  <div class="dash-row">
    ${byId(s.id) ? `<a class="dash-link" href="/webinars/${s.id}">${t('Webinar overview', 'ვებინარის აღწერა')} ${icon('arrow-right', 16)}</a>` : ''}
    ${s.moduleId ? `<a class="dash-link" href="/account/modules/${s.moduleId}">${t('View module', 'მოდულის ნახვა')} ${icon('arrow-right', 16)}</a>` : ''}
  </div>`;
}

function community(owned, access, lang, general) {
  const t = translate(lang);
  if (!owned.length)
    return empty(
      lang,
      t('Learn with other students', 'ისწავლეთ სხვა მონაწილეებთან ერთად'),
      t(
        'After you join a webinar, you can access the student Telegram groups here.',
        'ვებინარზე რეგისტრაციის შემდეგ აქ შეძლებთ სტუდენტების Telegram ჯგუფებში გაწევრიანებას.'
      )
    );
  const groups = new Map();
  if (general) groups.set(general, []);
  for (const s of owned) {
    const url = access.get(s.id).telegramUrl;
    if (!url) continue;
    if (!groups.has(url)) groups.set(url, []);
    groups.get(url).push(s);
  }
  if (!groups.size)
    return `<section class="dash-upcoming">
    ${resource(
      null,
      t('Join on Telegram', 'Telegram-ში გაწევრიანება'),
      'send',
      t(
        'Your Telegram links will appear here when the groups open.',
        'Telegram-ის ბმულები აქ ჯგუფების გახსნისთანავე გამოჩნდება.'
      )
    )}
  </section>`;
  return [...groups]
    .map(([url, items]) => {
      const series =
        items.length > 1 && items.every((s) => s.moduleId === items[0].moduleId) && anyModule(items[0].moduleId);
      const label =
        url === general
          ? t('Student community', 'სტუდენტების ჯგუფი')
          : series
            ? series.title[lang]
            : items.map((s) => s.title[lang]).join(' · ');
      return `<article class="dash-group">${icon('users', 24)}<h2>${esc(label)}</h2>
      ${external(url, t('Join on Telegram', 'Telegram-ში გაწევრიანება'), 'send', 'btn btn-outline')}</article>`;
    })
    .join('');
}

function orderHeading(order, lang) {
  const series = modules.find(
    (m) =>
      m.sessionIds.length === order.sessionIds.length && m.sessionIds.every((id) => order.sessionIds.includes(id))
  );
  const t = translate(lang);
  const items = order.sessionIds.map(anySession);
  if (!items.length || !items.every(Boolean)) return `<h2>${esc(order.productName)}</h2>`;
  const count = items.length;
  const title =
    series?.title[lang] || (count === 1 ? items[0].title[lang] : t('{count} webinars', '{count} ვებინარი', { count }));
  const prefix = order.status === 'paid' ? '/account' : '';
  const path = series ? '/modules/' + series.id : count === 1 && (prefix || byId(items[0].id)) ? '/webinars/' + items[0].id : null;
  const heading = path ? `<a href="${prefix}${path}">${esc(title)} ${icon('arrow-up-right', 18)}</a>` : esc(title);
  return (
    `<h2>${heading}</h2>` +
    (count > 1
      ? `<details>
    <summary>${t('Included webinars', 'ვებინარების სია')}</summary>
    <ol>${items.map((s) => `<li><a href="${prefix}/webinars/${s.id}">${esc(s.title[lang])}</a></li>`).join('')}</ol>
  </details>`
      : '')
  );
}

function orders(items, lang) {
  const t = translate(lang);
  if (!items.length)
    return empty(
      lang,
      t('No orders yet', 'ჯერ არ გაქვთ შეკვეთები'),
      t('Your orders and payment updates will appear here.', 'აქ გამოჩნდება თქვენი შეკვეთები და გადახდის სტატუსი.')
    );
  const labels = {
    paid: t('Paid', 'გადახდილია'),
    pending: t('Pending', 'გადასახდელია'),
    awaiting_confirmation: t('Under review', 'მოწმდება'),
    failed: t('Failed', 'ვერ შესრულდა'),
    cancelled: t('Cancelled', 'გაუქმებულია'),
  };
  const providers = { stripe: 'Stripe', paypal: 'PayPal', usdt_bep20: 'USDT · BEP20' };
  const formatter = new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Tbilisi',
  });
  return items
    .map((o) => {
      const created = formatter.format(new Date(o.createdAt.replace(' ', 'T') + 'Z'));
      const action =
        o.status === 'pending' ? t('Resume payment', 'გადახდის გაგრძელება') : t('View order', 'შეკვეთის ნახვა');
      return `<article class="dash-order">
      <div>
        <span class="muted">${esc(created)} · ${esc(o.id)}</span>
        ${orderHeading(o, lang)}
        <a class="dash-link" href="/success?order=${encodeURIComponent(o.id)}">${action} ${icon('arrow-right', 16)}</a>
      </div>
      <div class="dash-amount">
        <span class="dash-status ${esc(o.status)}">${esc(labels[o.status] || o.status)}</span>
        <strong>${o.currency === 'USD' ? money(Math.round(o.amount * 100)) : esc(o.amount + ' ' + o.currency)}</strong>
        <span class="muted">${esc(providers[o.provider] || o.provider)}</span>
      </div>
    </article>`;
    })
    .join('');
}

function profile(req, db) {
  const t = translate(req.lang);
  const { name, email, email_verified_at, password_hash } = req.user;
  const answers = new Map(readAnswers(db, 'user', req.user.id).map((a) => [a.field, a.value]));
  return `<form id="dash-profile" class="dash-form">
    <label>${t('Full name', 'სახელი და გვარი')}
      <input class="field" name="name" maxlength="80" value="${esc(name)}" autocomplete="name">
    </label>
    <label>${t('Email address', 'ელფოსტა')}
      <input class="field" type="email" name="email" value="${esc(email)}" readonly autocomplete="email">
    </label>
    ${email_verified_at ? `<small>${icon('circle-check', 16)} ${t('Email verified', 'ელფოსტა დადასტურებულია')}</small>` : ''}
    ${customFields(getForm(db, 'signup').fields).map((f) => renderField(f, req.lang, { value: answers.get(f.id) })).join('')}
    <label class="dash-check">
      <input type="checkbox" name="newsletter" ${subscribed(db, email) ? 'checked' : ''}>
      <span>${t('Send me news about webinars, modules and special offers.', 'მსურს სიახლეების მიღება ვებინარებზე, მოდულებსა და სპეციალურ შეთავაზებებზე.')}
        <span class="muted">${t('Receipts and event reminders arrive even if you unsubscribe.', 'გამოწერის გაუქმების შემდეგაც მიიღებთ ქვითრებსა და შეხსენებებს ღონისძიებებზე.')}</span>
      </span>
    </label>
    <div class="dash-row"><button type="submit" class="btn btn-primary">${t('Save changes', 'ცვლილებების შენახვა')}</button>
      <span role="status"></span>
    </div>
  </form>
  ${password_hash ? `<form id="dash-password" class="dash-form">
    <h2>${t('Change password', 'პაროლის შეცვლა')}</h2>
    <p class="muted">${t('Your other devices will be signed out.', 'სხვა მოწყობილობებზე სესია დასრულდება.')}</p>
    <input type="text" name="username" value="${esc(email)}" autocomplete="username" hidden>
    <label>${t('Current password', 'მიმდინარე პაროლი')}
      <input class="field" type="password" name="current" required maxlength="256" autocomplete="current-password"></label>
    <label>${t('New password', 'ახალი პაროლი')}
      <input class="field" type="password" name="password" required minlength="8" maxlength="256" autocomplete="new-password" aria-describedby="password-rule"></label>
    <span class="muted dash-hint" id="password-rule">${t('At least 8 characters', 'მინიმუმ 8 სიმბოლო')}</span>
    <label>${t('Confirm password', 'გაიმეორეთ პაროლი')}
      <input class="field" type="password" name="confirm" required minlength="8" maxlength="256" autocomplete="new-password"></label>
    <div class="dash-row"><button type="submit" class="btn btn-primary">${t('Change password', 'პაროლის შეცვლა')}</button>
      <a class="dash-link" href="/forgot">${t('Forgot password?', 'დაგავიწყდათ პაროლი?')}</a>
      <span role="status"></span>
    </div>
  </form>` : `<form id="dash-reset" class="dash-form">
    <h2>${t('Password', 'პაროლი')}</h2>
    <p class="muted">${t('Use an email link to set a new password for this account.', 'ახალი პაროლის დასაყენებლად გამოიყენეთ ელფოსტაზე გამოგზავნილი ბმული.')}</p>
    <div class="dash-row"><button type="submit" class="btn btn-outline">${t('Send reset link', 'ბმულის გაგზავნა')}</button>
      <span role="status"></span>
    </div>
  </form>`}`;
}

export function dashboardPages(app, db) {
  app.use('/account', (req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    if (!req.user) return res.redirect('/signin?next=' + encodeURIComponent(req.originalUrl));
    next();
  });

  app.get(
    ['/account', '/account/modules', '/account/modules/:id', '/account/community', '/account/webinars/:id'],
    (req, res) => {
      const { lang, user } = req;
      const t = translate(lang);
      const access = new Map(getAccess(db, user.id, lang).map((entry) => [entry.id, entry]));
      const owned = allSessions.filter((s) => access.has(s.id));
      if (req.params.id && req.path.startsWith('/account/modules/')) {
        const m = anyModule(req.params.id);
        if (!m || !sessionsIn(m, access).some((id) => access.has(id)))
          return page(req, res.status(404), db,
            '/account/modules',
            t('Module unavailable', 'მოდული მიუწვდომელია'),
            ''
          );
        return page(req, res, db, '/account/modules', m.title[lang], moduleDetail(m, access, lang));
      }
      if (req.params.id) {
        const s = owned.find((item) => item.id === req.params.id);
        if (!s)
          return page(req, res.status(404), db,
            '/account',
            t('Webinar unavailable', 'ვებინარი მიუწვდომელია'),
            `<p class="muted">${t('This webinar isn’t in your account.', 'ეს ვებინარი თქვენს ანგარიშზე არ იძებნება.')}</p>`
          );
        return page(req, res, db, '/account', s.title[lang], participant(s, access.get(s.id), lang));
      }
      const path = req.path.replace(/\/$/, '');
      if (path === '/account/modules')
        return page(req, res, db, path, t('My modules', 'ჩემი მოდულები'), myModules(access, lang));
      if (path === '/account/community')
        return page(req, res, db, path, t('Community', 'საზოგადოება'), community(owned, access, lang, privateLink(db, 'TELEGRAM_URL')));
      const waiting = getOrders(db, user.id).some(
        (o) =>
          ['pending', 'awaiting_confirmation'].includes(o.status) &&
          o.sessionIds.length &&
          o.sessionIds.every((id) => !access.has(id))
      );
      page(req, res, db, '/account', t('My webinars', 'ჩემი ვებინარები'), webinars(owned, lang, waiting));
    }
  );

  app.get('/account/history', (req, res) =>
    page(req, res, db,
      '/account/history',
      translate(req.lang)('Purchase history', 'შესყიდვების ისტორია'),
      orders(getOrders(db, req.user.id), req.lang)
    )
  );
  app.get('/account/profile', (req, res) =>
    page(req, res, db,
      '/account/profile',
      translate(req.lang)('Profile settings', 'პროფილის პარამეტრები'),
      profile(req, db)
    )
  );
}
